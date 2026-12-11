# Offline Ledger — Phase 2: Automated Ingestion & The Regex Engine

> Companion to the Phase 1 docs. Phase 2 turns the manual ledger into a
> semi-automated tracker: it **reads** financial messages on-device, **parses**
> them with deterministic regex, and queues every result for user review via
> the **Review Popup** (see `plan/features/review-popup/spec.md`). Nothing commits
> silently — the popup is the gate for all SMS-sourced transactions.
>
> **Hard constraint:** the Phase 1 database schema stays intact. Phase 2 only
> *adds* tables/columns and a processing layer on top.

---

## 0. Guiding Principles

1. **Nothing auto-commits silently, ever.** Every SMS-sourced transaction goes
   through the Review Popup before touching the ledger. Confidence score
   determines how pre-filled the card is, not whether to skip review.
2. **Deterministic, not magic.** Pure regex + a routing table. Same input →
   same output, every time. Debuggable and offline.
3. **Ingestion is dumb and fast; parsing is separate.** The receiver only
   captures raw text to a staging table. All parsing happens off the UI thread,
   asynchronously, and is fully re-runnable.
4. **Raw text is sacred.** Every auto transaction keeps a link to the original
   message so you can re-parse, audit, or debug a bad rule later.
5. **The app learns from corrections.** When you fix a parse/category in the
   Review Queue, the merchant routing table updates so the next one is automatic.

---

## 1. ⚠️ Platform Reality Check (read first — it shapes everything)

Automated message reading is heavily constrained. The chosen approach matters
more than the code.

### 1.1 Android `READ_SMS` — the Play Store problem
- `READ_SMS` / `RECEIVE_SMS` are **restricted permissions**. Google Play only
  allows them for apps whose **core function** is being the default SMS/Call
  handler (plus a few narrow exceptions). A personal finance app reading bank
  SMS will **fail Play Store review**.
- **Viable paths:**
  - **(A) Sideload / personal build only** (EAS internal distribution, no Play
    listing). Perfect for a personal tool. ✅ Recommended for this project.
  - **(B) Publish via Play with a Permissions Declaration** — high friction,
    likely rejected for this use case. ❌
  - **(C) Notification Listener Service** instead of SMS (see below) — broader,
    not bound by SMS policy, but has its own disclosure rules.

### 1.2 Notification Listener (recommended primary, or fallback)
- `NotificationListenerService` reads the *notifications* posted by banking/UPI
  apps (GPay, PhonePe, Paytm, bank apps) **and** SMS notifications.
- Pros: works even when the bank pushes via app (not just SMS); single channel
  for SMS + app notifications.
- Cons: requires the user to grant "Notification access" in system settings
  (can't be a runtime dialog); text format varies per app; only fires while the
  notification is posted.

### 1.3 iOS

> ⏳ **Deferred — Android ships first.** iOS support is **planned for a later
> milestone** (see `features/build-release.md §0`). This is the iOS plan, not dead
> reference — just not part of the current Android-first build.

- iOS **cannot** read SMS or other apps' notifications. Phase 2 automation is
  **Android-only**. iOS users stay on Phase 1 manual entry (the app degrades
  gracefully — automation features simply hidden).

### 1.4 Expo implications
- `READ_SMS` and a notification-listener service need **native modules** →
  **EAS Development Build / custom dev client**. This does **not** run in Expo Go.
- Likely libraries (verify maintenance/compat at build time):
  - SMS broadcast: `react-native-android-sms-listener` / a maintained fork, or a
    small custom `BroadcastReceiver` (`android.provider.Telephony.SMS_RECEIVED`).
  - Notification listener: `react-native-android-notification-listener`.
  - Background: `expo-task-manager` + `expo-background-fetch` for catch-up scans;
    the broadcast receiver handles real-time.
- An **Expo config plugin** is needed to inject the permissions, the receiver,
  and the service into `AndroidManifest.xml`.

> **Decision to confirm:** Default to **(A) sideloaded personal build** +
> **SMS broadcast receiver as primary**, with **Notification Listener as an
> optional secondary source**. The rest of this doc assumes that.

---

## 2. Architecture Overview

```
   ┌──────────────┐    ┌──────────────┐
   │ SMS received  │    │ Notification  │     ← OS event sources (Android)
   │ (BroadcastRx) │    │ Listener Svc  │
   └──────┬───────┘    └──────┬───────┘
          │  raw text + sender + ts          (ingestion = dumb & instant)
          └────────┬───────────┘
                   ▼
        ┌─────────────────────┐
        │  raw_messages (DB)   │  status = NEW   ← staging table, source of truth
        └──────────┬──────────┘
                   ▼  (async, off UI thread)
        ┌─────────────────────┐
        │  Processing Queue    │
        │  1. Pre-filter       │  is this financial? sender allowlist + keywords
        │  2. Regex pipeline   │  extract amount/type/merchant/last4/balance
        │  3. Confidence score │
        │  4. Dedup check      │
        │  5. Auto-categorize  │  merchant_routes → category + tags
        └──────────┬──────────┘
            high conf │       │ low conf / partial / unknown merchant
                      ▼       ▼
            ┌──────────────┐ ┌──────────────────┐
            │ transactions │ │  Review Queue     │  status = PENDING
            │ (COMMITTED,  │ │  (Dashboard badge)│  → user fixes → commit
            │  source=AUTO)│ └──────────────────┘     → optionally learn route
            └──────────────┘
```

Key idea: **staging (`raw_messages`) → processing → either ledger or review.**
Parsing is idempotent and re-runnable, so improving a rule can re-process old
messages.

---

## 3. Database Additions (additive only)

### 3.1 New table: `raw_messages` (staging)
| Column | Type | Notes |
| :--- | :--- | :--- |
| `id` | TEXT | PK (UUID) |
| `source` | TEXT | CHECK IN ('SMS','NOTIFICATION') |
| `sender` | TEXT | e.g. `VM-HDFCBK`, or package `com.phonepe.app` |
| `body` | TEXT | raw payload (sacred, never edited) |
| `received_at` | INTEGER | epoch ms |
| `hash` | TEXT | UNIQUE — dedup of identical messages (sender+body+ts bucket) |
| `status` | TEXT | CHECK IN ('NEW','IGNORED','PENDING','COMMITTED','FAILED') |
| `parsed_json` | TEXT | nullable — last parse result (debug/audit) |
| `confidence` | REAL | nullable — 0..1 |
| `matched_rule` | TEXT | nullable — which rule id matched |
| `transaction_id` | TEXT | nullable, FK → transactions(id) ON DELETE SET NULL |
| `created_at` | INTEGER | epoch ms |

### 3.2 New table: `merchant_routes` (learnable routing table)
| Column | Type | Notes |
| :--- | :--- | :--- |
| `id` | TEXT | PK (UUID) |
| `match_type` | TEXT | CHECK IN ('CONTAINS','REGEX','EXACT') |
| `pattern` | TEXT | e.g. `SWIGGY`, `ZOMATO`, `UBER` (COLLATE NOCASE) |
| `category_id` | TEXT | FK → categories(id) ON DELETE SET NULL |
| `tag_ids` | TEXT | nullable — CSV of tag ids to auto-attach |
| `priority` | INTEGER | higher wins on multiple matches |
| `source` | TEXT | CHECK IN ('SEED','LEARNED') — learned from user corrections |
| `hit_count` | INTEGER | usage analytics / pruning |
| `enabled` | INTEGER | 0/1 |

### 3.3 New table: `parsing_rules` (optional in DB; can be code-defined)
Keep the regex dictionary **in versioned code** (`src/ingestion/rules/`) for
testability, but optionally mirror metadata in a DB table so the Settings screen
can enable/disable/reorder without a rebuild.

| Column | Type | Notes |
| :--- | :--- | :--- |
| `id` | TEXT | PK — stable rule key (e.g. `hdfc-debit-v1`) |
| `bank_sender` | TEXT | sender allowlist pattern this rule applies to |
| `priority` | INTEGER | evaluation order |
| `enabled` | INTEGER | 0/1 |
| `notes` | TEXT | human description |

### 3.4 Columns added to `transactions` (Phase 1 table)
| Column | Type | Notes |
| :--- | :--- | :--- |
| `source` | TEXT | CHECK IN ('MANUAL','AUTO'), default 'MANUAL' |
| `raw_message_id` | TEXT | nullable, FK → raw_messages(id) ON DELETE SET NULL |
| `confidence` | REAL | nullable (AUTO only) |
| `account_last4` | TEXT | nullable — extracted "A/c XX1234" |

> All additions are nullable / defaulted → **existing Phase 1 rows and code keep
> working unchanged.** Bump `user_version` and ship a migration.

### 3.5 Dedup strategy
Two layers:
1. **Message-level:** `raw_messages.hash` UNIQUE (same SMS delivered twice).
2. **Transaction-level:** before committing an AUTO tx, check for an existing tx
   with same `amount` + `type` + `account_last4` within a **±90s window** — guards
   against the same payment arriving via **both** SMS *and* app notification.
   If matched, link the new raw_message to the existing tx and mark COMMITTED
   (no duplicate ledger row).

---

## 4. The Regex Parsing Pipeline

### 4.1 Pre-filter (cheap reject)
Before regex, drop obvious non-financial messages:
- **Sender allowlist:** known bank/UPI handles (configurable list:
  `*HDFCBK`, `*ICICIB`, `*SBIINB`, `*PYTM`, `*AXISBK`, GPay/PhonePe packages…).
- **Keyword gate:** body must contain a money signal (`credited`, `debited`,
  `spent`, `received`, `Rs`, `INR`, `₹`, `txn`, `UPI`, `A/c`).
- Anything failing → `status = IGNORED` (kept for audit, never shown).

### 4.2 Field extraction (ordered, named-capture regex)
Each rule is `{ id, senderMatch, regexes }` extracting:
| Field | Example source | Notes |
| :--- | :--- | :--- |
| `amount` | `Rs.420.00`, `INR 1,240`, `₹85,000` | strip commas, parse float |
| `type` | `debited`/`spent`/`paid` → DEBIT; `credited`/`received` → CREDIT | keyword map |
| `merchant` | `to SWIGGY`, `at UBER`, `VPA swiggy@ybl` | raw merchant string |
| `account_last4` | `A/c XX1234`, `Card ending 5678` | optional |
| `balance` | `Avl Bal Rs.…` | optional, ignored for now (future) |
| `timestamp` | `on 27-06-26` | fall back to `received_at` if absent |
| `ref/UPI id` | `UPI Ref 4567…` | optional, aids dedup |

- Use **named capture groups** + a normalization step (`normalizeAmount`,
  `normalizeMerchant` → uppercase, trim VPA suffixes like `@ybl`).
- Rules tried in `priority` order; **first full match wins**, but partial matches
  are recorded for confidence scoring.

### 4.3 Confidence scoring
Score 0..1 from which critical fields resolved:
- `amount` found → +0.5 (required; no amount = auto-fail → PENDING)
- `type` found → +0.25
- `merchant` found → +0.15
- merchant matched a `merchant_route` → +0.10

Confidence determines **card pre-fill quality** in the Review Popup, not
whether to auto-commit (nothing auto-commits):
- **≥ 0.85** → fully pre-filled card, user swipes right in one second.
- **0.5 – 0.85** → partially pre-filled, category may be missing.
- **< 0.5 or no amount** → card flagged incomplete, inline edit required before confirm.

See `plan/features/review-popup/spec.md` for the full popup design.

### 4.4 Execution model (off the UI thread)
- A `ProcessingQueue` drains `raw_messages WHERE status='NEW'` in batches.
- Triggered by: (a) the broadcast receiver after insert, (b) app foreground
  ("catch-up scan"), (c) `expo-background-fetch` periodic.
- Work is chunked + `await`ed so the JS thread never blocks; writes batched in a
  single `withTransactionAsync`.
- **Idempotent & re-runnable:** a "Re-process" action can reset matched messages
  to NEW and re-run after rules improve.

---

## 5. Auto-Categorization & Smart Tagging

The `merchant_routes` table is the brain:
1. Extract & normalize `merchant` (e.g. `SWIGGY*ORDER` → `SWIGGY`).
2. Find best matching route (EXACT > CONTAINS > REGEX, then `priority`).
3. Apply its `category_id` and auto-attach its `tag_ids` (e.g. Swiggy/Zomato →
   category **Food** + tag **#Food**; Uber/Ola → **Transport** + **#Cab**).
4. Increment `hit_count`.
5. No match → category left null ("Uncategorized") → pushed to Review Queue.

**Learning loop:** when the user fixes a category in the Review Queue, offer
*"Always categorize MERCHANT as X?"* → upsert a `LEARNED` route. Next time it's
automatic. This is how the routing table grows without manual config.

**Seed routes** ship with common Indian merchants (Swiggy, Zomato, Uber, Ola,
Amazon, Flipkart, BigBasket, Blinkit, Jio, Airtel, electricity boards, common
salary credit patterns, etc.).

---

## 6. The Review Popup (UX)

See `plan/features/review-popup/spec.md` for the full design.

Summary for Phase 2:
- Card-stack popup slides up on every app open when pending count > 0.
- Each card: amount, type, merchant, **empty category picker** (user fills it),
  raw SMS (collapsed).
- Swipe right = confirm; swipe left = inline edit.
- Dashboard shows a pending banner ("4 transactions pending review").
- Pending items excluded from dashboard totals until committed.
- Category is empty in Phase 2 — user picks on each card.
  Phase 3 pre-fills from merchant routes; Phase 5 adds LLM suggestion.

---

## 7. Settings Additions

New **Automation** section (Android only; hidden on iOS):
- **Enable auto-ingestion** (master toggle) + permission status row with a
  "Grant access" deep-link to system settings (SMS / Notification access).
- **Source selection:** SMS / Notifications / both.
- **Review popup** toggle (enabled by default, can be disabled by power users).
- **Sender allowlist** editor (add/remove bank handles).
- **Manage merchant routes** (list, edit, enable/disable, see hit counts,
  delete learned routes).
- **Manage parsing rules** (advanced: enable/disable/reorder; view which rule
  matched recent messages).
- **Re-process messages** (re-run the pipeline over stored raw messages after a
  rule change).
- **Ignored messages** viewer (debug why something didn't parse) + "force parse".

---

## 8. Folder Structure Additions

```
src/
├── ingestion/
│   ├── receiver.ts          # bridges native SMS broadcast → raw_messages insert
│   ├── notificationListener.ts
│   ├── queue.ts             # ProcessingQueue: drain NEW → parse → route
│   ├── prefilter.ts         # sender allowlist + keyword gate
│   ├── parser.ts            # runs rules, extracts fields, scores confidence
│   ├── confidence.ts
│   ├── dedup.ts             # message hash + ±90s transaction dedup
│   ├── categorizer.ts       # merchant_routes matching + learning
│   └── rules/
│       ├── index.ts         # ordered rule registry
│       ├── hdfc.ts          # per-bank rule modules
│       ├── icici.ts
│       ├── sbi.ts
│       ├── upi-generic.ts
│       └── __tests__/       # golden-message → expected-parse tests (critical)
├── dao/
│   ├── rawMessages.ts
│   └── merchantRoutes.ts
├── features/
│   └── review-queue/        # Dashboard banner + Review screen + item card
└── native/                  # config plugin + manifest injections
```

---

## 9. Testing Strategy (non-negotiable for a regex engine)

- **Golden corpus:** a folder of real (anonymized) bank/UPI message samples per
  bank, each with an expected parsed object. Run on every change.
- **Snapshot tests** for confidence scoring and merchant normalization.
- **Dedup tests:** same payment via SMS + notification → exactly one tx.
- **Migration test:** Phase 1 DB → Phase 2 schema, existing rows untouched.
- Treat false-positive auto-commits as the worst bug class — bias rules toward
  "send to review" when unsure.

---

## 10. Feature Checklist (Phase 2 Definition of Done)

### Native / permissions
- [ ] EAS dev build + config plugin injecting permissions/receiver/service
- [ ] SMS broadcast receiver → raw_messages insert (real-time)
- [ ] (Optional) Notification listener service → raw_messages
- [ ] Permission request + status UI; graceful iOS hide
- [ ] Background catch-up scan (background-fetch / on-foreground)

### Data
- [ ] Migration adds `raw_messages`, `merchant_routes`, (opt) `parsing_rules`
- [ ] `transactions` gains `source`, `raw_message_id`, `confidence`, `account_last4`
- [ ] Message hash dedup + ±90s transaction dedup
- [ ] Seed merchant routes + sender allowlist

### Parsing pipeline
- [ ] Pre-filter (sender + keyword)
- [ ] Ordered regex rule registry w/ named captures + normalization
- [ ] Amount/type/merchant/last4/timestamp/ref extraction
- [ ] Confidence scoring + thresholds
- [ ] Idempotent, off-UI-thread processing queue + re-process action
- [ ] Golden-corpus test suite

### Categorization
- [ ] merchant_routes matching (EXACT/CONTAINS/REGEX + priority)
- [ ] Auto category + auto tags
- [ ] Learning loop (corrections → LEARNED routes)

### Review queue
- [ ] Dashboard pending banner + tab badge
- [ ] Review screen w/ editable parsed guess + raw text
- [ ] Confirm / Dismiss / Confirm-all + "remember merchant"
- [ ] Pending items excluded from totals/ledger until committed

### Settings
- [ ] Automation toggle + thresholds + source selection
- [ ] Sender allowlist editor
- [ ] Manage merchant routes / parsing rules
- [ ] Re-process + ignored-messages viewer

---

## 11. Build Order

1. **EAS dev build + config plugin** — prove a single SMS reaches JS and lands in
   `raw_messages`. (De-risk the native layer first; it's the riskiest part.)
2. **Schema migration** + `raw_messages` / `merchant_routes` DAOs.
3. **Parser + golden corpus** — build rules test-first against real samples.
4. **Processing queue + confidence + dedup** (still no UI; verify via DB).
5. **Categorizer + seed routes.**
6. **Review Queue UI** + Dashboard banner.
7. **Settings/automation controls + learning loop.**
8. **Background scan + polish + safety defaults (review-everything on first run).**

---

## 12. Out of Scope (→ Phase 3 and beyond)

- ❌ **LLM-based parsing/categorization** — Phase 3 (fallback for messages regex
  can't handle; uses the same Review Queue plumbing).
- ❌ iOS automation (platform-impossible for SMS).
- ❌ Cloud sync / multi-device.
- ❌ Bank API / account aggregator integration.
- ❌ Balance tracking / reconciliation (balance is captured but unused for now).
- ❌ Recurring-transaction detection.

---

## 13. Open Decisions (confirm before building)

1. **Primary source:** SMS broadcast receiver, Notification Listener, or both?
   (Recommend: SMS primary, notifications optional secondary.)
2. **Distribution:** sideloaded personal build (avoids Play SMS policy) — confirm
   you're OK not listing on Play Store. ✅ assumed.
3. **Review popup:** ships enabled by default; every SMS transaction goes through
   it. No auto-commit path (see `plan/features/review-popup/spec.md`).
4. **Rules in code vs DB:** code-defined regex (testable) with DB-backed
   enable/disable metadata? (Recommended.)
5. **Banks/UPI apps to support first:** which banks + UPI apps do you actually use?
   That defines the initial rule set + golden corpus.


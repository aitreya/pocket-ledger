# Offline Ledger — Phase 2 UI/UX Spec

> Companion to `phase2/spec.md` and `plan/features/review-popup/spec.md`.
> Phase 2 adds **automated ingestion** UI on top of the Phase 1 app. It does
> **not** redefine the design system — it inherits every token, component, and
> pattern from `phase1/ui.md §1–§2` and only adds what's new.
>
> **North-star UX metric (Phase 2):** open app → all SMS transactions reviewed
> and committed in **one swipe each**, with zero silent writes to the ledger.
>
> **Platform note:** every automation surface in this doc is **Android-only** in
> Phase 2. On iOS the app degrades to the Phase 1 manual ledger — automation rows
> are hidden, not disabled (§9).

---

## 1. What's New in the UI (at a glance)

| Surface | Type | Where |
| :--- | :--- | :--- |
| **Review Popup** | bottom sheet card-stack | over any tab, on app open |
| **Pending banner** | persistent card | top of Dashboard |
| **Tab badge** | count dot | Dashboard tab icon |
| **AUTO source mark** | row affordance | Ledger `TxRow` |
| **Automation section** | settings group + sub-screens | Settings |
| **Permission gate** | runtime dialog + status row | Settings / first run |

The Review Popup is the centrepiece and is fully specified in
`plan/features/review-popup/spec.md`. This doc covers the **Phase 2 variant** of
that popup (empty category) plus all the **surrounding** surfaces Phase 2 adds.

---

## 2. New Design Tokens (additive to `phase1/ui.md §1`)

### 2.1 Color

| Token | Light | Dark | Use |
| :--- | :--- | :--- | :--- |
| `pending` | `#8B5CF6` (violet) | `#A78BFA` | pending-review accents, banner, badge |
| `auto` | `#0EA5E9` (sky) | `#38BDF8` | "AUTO" source mark on rows/cards |
| `permGranted` | reuse `credit` | reuse `credit` | permission status = on |
| `permDenied` | reuse `debit` | reuse `debit` | permission status = blocked |
| `permPartial` | reuse `warning` | reuse `warning` | permission needs attention |
| `confHi` / `confMid` / `confLo` | `credit` / `warning` / `textMuted` | same | confidence dot (debug surfaces only) |

> **Rule:** `pending` violet is reserved for the *review state* — banner, badge,
> progress bar in the popup. It never colors an amount (amounts always use
> `debit`/`credit` per Phase 1). `auto` sky is only the tiny source mark.

### 2.2 New iconography

- `⏳` pending review · `⚡`/`◎` AUTO source · `✎` edit · `✓` confirm
- `🔒` permission required · `↺` re-process · `🚫` ignored message

---

## 3. New Components (additive to `phase1/ui.md §2`)

| Component | Notes |
| :--- | :--- |
| `ReviewStack` | the card-stack popup container (see review-popup spec §5) |
| `ReviewCard` | one pending transaction card, with inline-edit mode |
| `PendingBanner` | Dashboard card: "N transactions pending review" |
| `SourceMark` | tiny `◎ AUTO` chip shown on auto-sourced `TxRow`/cards |
| `PermissionRow` | label + status pill + action (`Grant ›` / `Enabled ✓`) |
| `SettingsToggleRow` | label + subtitle + `Switch` (reused across all later phases) |
| `RouteRow` | merchant-route list item (pattern → category · hit count) |
| `RawMessageRow` | ignored/raw message viewer item (sender · body · status) |
| `RuleRow` | parsing-rule list item with enable toggle + reorder handle |
| `ConfirmAllBar` | sticky bottom bar in popup: "Confirm all fully categorized (N)" |
| `UndoToast` | extends Phase 1 `Toast`: 3s confirm-undo for popup commits |

> `ReviewStack` / `ReviewCard` live in `src/features/review-popup/`. Everything
> else lives in `src/features/automation/` or extends `src/components/`.

---

## 4. Navigation Additions

```
Bottom Tab Bar                         (unchanged from Phase 1)
├── ⬜ Dashboard   ← gains PendingBanner + tab badge
├── ☰ Ledger       ← TxRow gains SourceMark
└── ⚙ Settings     ← gains "Automation" section

Presented as BOTTOM SHEET (over any tab, highest priority):
└── Review Popup (ReviewStack)   ← on app foreground when pending_count > 0

Settings → Automation pushes these sub-screens:
├── Sender allowlist editor
├── Merchant routes manager       (basic; Phase 3 expands → "Merchant Map")
├── Parsing rules (advanced)
├── Ignored messages viewer
└── Re-process messages (action + progress)
```

**Mount priority:** the Review Popup outranks every other auto-presented sheet.
If the app opens straight into another modal (e.g. a deep link to Add), the popup
waits until that modal is dismissed, then slides up (review-popup spec §1).

---

## 5. Screen-by-Screen

### 5.1 Review Popup — Phase 2 variant

> Full design, swipe physics, stack behaviour, batch approve, undo, and dismiss
> rules live in **`plan/features/review-popup/spec.md`**. This is only the
> **Phase 2 delta**: the card has **no category pre-fill** — the user picks one
> on every card.

```
┌─────────────────────────────────────────┐
│  ⏳ Pending · 1 of 4        ━━░░░░░░░░   │  ← counter + progress (pending violet)
├─────────────────────────────────────────┤
│                                          │
│  −₹420                          ◎ AUTO   │  ← amount (debit red) + source mark
│  Swiggy · Today 2:14 PM                  │  ← merchant + timestamp (if parsed)
│                                          │
│  Category   ⊕ Pick a category   ‹needs› │  ← EMPTY in Phase 2 — pulses softly
│  Tags       + add                        │
│  Note       Add a note…                  │
│                                          │
│  ───────────────────────────────────── │
│  VM-HDFCBK: "Rs.420 debited …"       ›  │  ← raw SMS (collapsed, tap to expand)
│                                          │
├─────────────────────────────────────────┤
│       [ ✎ Edit ]        [ ✓ Confirm ]    │
└─────────────────────────────────────────┘
   ↑ swipe left            swipe right ↑
```

Phase 2 specifics:
- **Category is empty** and the row **pulses** (subtle highlight) to signal the
  one required action. Swipe-right on an empty card is **soft-blocked**: a gentle
  haptic + inline nudge *"Add a category to confirm"* — but the user **can
  override** and confirm uncategorized (some transactions genuinely don't need
  one). Matches review-popup spec §3 + improvement #3.
- **Tapping the category row** opens the same Phase 1 category bottom-sheet
  picker (chips + "＋ New category"). Reuse, don't rebuild.
- **`◎ AUTO` mark** on every card distinguishes SMS-sourced from manual.
- **Confidence is invisible here** — it only governed pre-fill quality upstream.
  No score is shown to the user (debug surfaces in Settings can show it).
- **Batch approve** (`ConfirmAllBar`) only appears once ≥2 cards already have a
  category — in Phase 2 that means after the user has filled them, so it's rare
  early and becomes useful as routes get learned in Phase 3.

Empty/zero state: if `pending_count` drops to 0 mid-review, the stack collapses
with a one-line success toast *"All caught up · N added"* and the sheet dismisses.

### 5.2 Dashboard — Pending Banner

**Goal:** make pending review impossible to miss, without polluting the totals.

```
┌─────────────────────────────────────────┐
│  Personal ▾                  June 2026 ‹›│
├─────────────────────────────────────────┤
│  ┌─────────────────────────────────────┐ │
│  │ ⏳ 4 transactions pending · ₹4,240  ›│ │  ← PendingBanner (pending violet)
│  └─────────────────────────────────────┘ │     tap → opens Review Popup
│  ┌───────────┐ ┌───────────┐ ┌─────────┐│
│  │ Expense   │ │ Income    │ │ Net     ││  ← totals EXCLUDE pending (unverified)
│  └───────────┘ └───────────┘ └─────────┘│
│  …                                        │
└─────────────────────────────────────────┘
```

- Sits **above** the summary cards. Shows count + summed pending amount.
- **Tap → opens the Review Popup immediately** (same entry as app-open trigger).
- **Disappears at count 0.** Pending transactions are **excluded** from all
  Dashboard totals, category bars, and Ledger until committed (review-popup §8).
- Tab badge mirrors the count on the Dashboard tab icon (OS-permitting also the
  app icon badge).

### 5.3 Ledger — AUTO source mark

The only Phase 2 change to the Ledger is a source affordance on `TxRow`:

```
│ ● Food   Swiggy · Lunch   ◎     −₹420 │  ← ◎ = AUTO (sky), absent = manual
│   2:14 PM                              │
```

- `◎ AUTO` (small, `auto` sky) sits before the amount on auto-sourced rows.
- **Tapping the row** opens the Phase 1 Edit modal as usual; for auto rows the
  modal gains a collapsed **"View original SMS"** affordance at the bottom
  (read-only raw text + sender). Raw text is sacred — never editable.
- Everything else (swipe-to-delete + undo, day headers, pagination) unchanged.

> Phase 3 adds a **long-press → "Map this merchant"** action to this same row
> (see `phase3/ui.md`).

### 5.4 Settings — Automation section

A new section appears **only on Android** (hidden entirely on iOS, §9). It slots
above "DATA" in the Phase 1 Settings list.

```
┌─────────────────────────────────────────┐
│  Settings                                │
├─────────────────────────────────────────┤
│  AUTOMATION                       Android │
│  Enable auto-ingestion              [⬤ ] │  ← master toggle (SettingsToggleRow)
│  SMS access                Granted  ✓     │  ← PermissionRow (permGranted)
│                                          │
│  Source           [ SMS · Notifs · Both ]│  ← SegmentedControl (Phase 2: SMS)
│  Show review popup                  [⬤ ] │  ← on by default
│                                          │
│  ● Merchant routes                    ›  │  ← → routes manager
│  ⚙ Parsing rules                      ›  │  ← → advanced rule list
│  ＃ Sender allowlist                   ›  │  ← → allowlist editor
│  🚫 Ignored messages          12      ›  │  ← → debug viewer
│  ↺ Re-process messages                ›  │  ← action + progress
│                                          │
│  DATA OFFLOAD … (Phase 1 below)          │
└─────────────────────────────────────────┘
```

- **Master toggle off** → all rows below collapse to a single explainer line
  *"Automatically log transactions from bank SMS."* + a "Turn on" CTA. No
  permission is requested until the user opts in.
- **Master toggle on, permission not yet granted** → the SMS-access row shows
  `Grant ›` (permDenied/permPartial accent) and tapping it fires the runtime
  dialog (§6). The toggle stays visually "armed but inactive" until granted.
- **Source** is a `SegmentedControl`; in Phase 2 only **SMS** is live —
  Notifications/Both render disabled with a "Phase 4" tooltip (or are simply
  hidden until Phase 4 ships; recommended: hide).

#### 5.4.1 Sender allowlist editor

```
┌─────────────────────────────────────────┐
│  ‹  Sender allowlist          + Add      │
│  Messages are only read from these       │  ← one-line explainer
│  senders. Bank handles rotate — keep      │
│  patterns broad (e.g. *HDFCBK).          │
│                                          │
│  *HDFCBK            HDFC Bank        ✕   │  ← RouteRow-style, swipe/✕ to remove
│  *ICICIB            ICICI Bank      ✕   │
│  *AXISBK            Axis Bank       ✕   │
│  *SBIINB            SBI             ✕   │
│  + Add pattern…                          │  ← inline add (pattern + label)
└─────────────────────────────────────────┘
```

- Patterns support a leading/trailing `*` wildcard (matches the spec's
  `*HDFCBK` style). Inline validation: warn if a pattern is so broad it would
  match everything.
- A short note reminds the user that the **pre-filter keyword gate** still runs
  even on allowlisted senders, so non-financial texts are dropped.

#### 5.4.2 Merchant routes manager (basic — Phase 3 expands this)

Phase 2 ships a **read-mostly** list so the user can see seed routes and delete
the few they don't want. Full CRUD, tabs, UPI rules, and the rule tester arrive
in Phase 3's **Merchant Map** (`phase3/ui.md §5.1`).

```
┌─────────────────────────────────────────┐
│  ‹  Merchant routes                      │
│  SEED (24)                               │
│  ┌─────────────────────────────────────┐│
│  │ contains "SWIGGY"  → Food   12 hits ›││  ← RouteRow (tap → simple edit)
│  │ contains "UBER"    → Transport  8 › ││
│  └─────────────────────────────────────┘│
│  LEARNED (0)                             │
│  Nothing yet — fix a category in review  │  ← empty state teases Phase 3 loop
│  and the app will remember it.           │
└─────────────────────────────────────────┘
```

#### 5.4.3 Parsing rules (advanced)

```
┌─────────────────────────────────────────┐
│  ‹  Parsing rules            advanced ⓘ  │
│  Order matters — first full match wins.  │
│                                          │
│  ⠿ hdfc-debit-v1     HDFC debit     [⬤]│  ← RuleRow: drag handle + enable
│  ⠿ icici-credit-v1   ICICI credit   [⬤]│
│  ⠿ upi-generic-v1    Generic UPI    [⬤]│
│                                          │
│  Recently matched:                       │
│  • "Rs.420 debited…" → hdfc-debit-v1     │  ← last N messages + which rule hit
└─────────────────────────────────────────┘
```

- Drag to reorder (changes `priority`); toggle to enable/disable.
- "Recently matched" gives the user a debugging window into the engine without
  leaving the app. Tapping a line opens the raw message + full parsed JSON.

#### 5.4.4 Ignored messages viewer (debug)

```
┌─────────────────────────────────────────┐
│  ‹  Ignored messages                     │
│  Texts the pre-filter skipped. Tap to    │
│  see why, or force a parse.              │
│                                          │
│  Airtel: "Your data pack…"               │
│   reason: no money keyword     Force ›   │  ← Force parse → pushes to pipeline
│  Mom: "call me"                          │
│   reason: sender not allowed   Force ›   │
└─────────────────────────────────────────┘
```

- **"Force ›"** runs the message through the full pipeline regardless of the
  pre-filter, landing it (if parseable) in the Review Popup. The primary tool for
  "why didn't my transaction show up?"

#### 5.4.5 Re-process messages

```
┌─────────────────────────────────────────┐
│  Re-process stored messages?             │
│  Re-runs parsing over all saved raw      │
│  messages after a rule change. Existing  │
│  committed transactions are not touched. │
│  [ Cancel ]            [ Re-process ]    │
└─────────────────────────────────────────┘
        → progress bar: "Re-processing 128 / 540…"
        → result toast: "9 new pending · 3 improved"
```

Idempotent (spec §4.4). Only resets `NEW`/`IGNORED`/`PENDING` rows; never
re-touches `COMMITTED`.

---

## 6. Permission Flow (Android)

Phase 2 needs only `READ_SMS` (on-open catch-up read). Keep it **contextual**,
never a cold-start wall.

```
Step 1 — user flips "Enable auto-ingestion" (Settings)
Step 2 — pre-permission explainer sheet (our UI, before the OS dialog):
         ┌──────────────────────────────────────┐
         │  📩  Read bank SMS                    │
         │  Ledger reads financial SMS on your   │
         │  device to suggest transactions.      │
         │  • Nothing is sent anywhere           │
         │  • You review every transaction       │
         │  • Turn off any time                  │
         │  [ Not now ]      [ Continue ]        │
         └──────────────────────────────────────┘
Step 3 — OS runtime dialog (system) → granted / denied
Step 4 — status row updates: Granted ✓  (or)  Denied → "Open settings ›"
```

- **Denied path:** the row turns `permDenied`, master toggle reverts to off, and
  tapping the row deep-links to the app's system settings page (can't re-prompt
  after a hard denial).
- **First successful grant → safety default:** a one-time info toast *"Review
  popup is on — nothing is added without your OK."* reinforces the no-silent-write
  guarantee (spec §11, build order step 8).

---

## 7. Cross-Screen Interaction Patterns (Phase 2 additions)

- **Nothing commits without a swipe.** The only path from SMS → ledger is a
  user confirm in the Review Popup. No screen ever writes an auto transaction
  silently. This is the defining interaction guarantee of Phase 2.
- **Pending is a first-class state.** Pending data is visible (banner, badge,
  popup) but **never** counted in totals/charts/ledger until committed.
- **Undo everywhere destructive feels.** Popup confirms get a 3s `UndoToast`
  (review-popup improvement #2); deletes keep the Phase 1 5s undo.
- **Raw text is always one tap away** and always read-only — on the card, on the
  auto `TxRow` edit modal, and in the ignored-messages viewer.

---

## 8. States Matrix (new surfaces — don't ship without these)

| Surface | Loading | Empty | Error | Special |
| :--- | :--- | :--- | :--- | :--- |
| Review Popup | card skeleton (rare) | auto-dismiss + "All caught up" | parse-fail card = incomplete, edit-only | oldest >2d → age header |
| Pending banner | hidden until count known | hidden at 0 | — | very large count → "99+" |
| Automation settings | inline spinners | toggle-off explainer | perm-denied row | iOS → whole section hidden |
| Allowlist editor | — | seed list always present | invalid pattern warning | over-broad pattern warning |
| Routes manager | skeleton rows | "no learned routes yet" | — | seed vs learned grouping |
| Ignored viewer | skeleton rows | "nothing ignored" | — | force-parse → moves to popup |
| Re-process | progress bar | n/a | partial-fail toast | "0 changes" result |

---

## 9. iOS Graceful Degradation

> ⏳ **Deferred — Android ships first.** iOS support is **planned for a later
> milestone** (see `features/build-release.md §0`). This is the iOS plan, not dead
> reference — just not part of the current Android-first build.

Phase 2 automation is **Android-only** (spec §1.3). On iOS:

- The entire **Automation** settings section is **hidden** (not shown-disabled —
  hiding avoids implying a future toggle that doesn't exist yet).
- No pending banner, no badge, no Review Popup — the app is exactly the Phase 1
  manual ledger.
- A single neutral line at the bottom of Settings → About: *"Automatic SMS
  capture is available on Android."* (Sets expectation; Phase 4 adds the iOS
  Shortcuts path and this line becomes a setup entry point.)
- **No code path** should assume automation exists — the popup mount, banner, and
  badge are all gated on `Platform.OS === 'android' && automationEnabled`.

---

## 10. Accessibility & Polish (Phase 2 additions to `phase1/ui.md §8`)

- [ ] **Swipe has a button equivalent.** Every card swipe (confirm/edit/skip)
      maps to a visible, labelled button — swipe is an accelerator, never the
      only way. Critical for switch-control / motor accessibility.
- [ ] Pending banner + badge announce count changes via `accessibilityLiveRegion`.
- [ ] `◎ AUTO` mark has an `accessibilityLabel` ("Automatically added from SMS").
- [ ] Soft-block nudge is announced to screen readers, not just haptic.
- [ ] Card stack respects reduce-motion (cross-fade instead of slide/scale).
- [ ] Permission explainer copy readable at largest dynamic type.
- [ ] Raw SMS expand/collapse is keyboard/switch operable.
- [ ] Confidence/debug surfaces never use color as the only signal.

---

## 11. Build Order for the Phase 2 UI Layer

1. **`ReviewCard` (static)** — render a pending row from `parsed_json`, no swipe
   yet. Wire the category picker (reuse Phase 1 sheet).
2. **`ReviewStack`** — stacking, progress/counter, swipe physics, button parity.
3. **Commit + `UndoToast`** — confirm → `commitMessage()`; 3s undo path.
4. **Mount trigger** — `AppState` active + `pending_count > 0` → present popup;
   respect mount priority.
5. **`PendingBanner` + tab/app badge** — Dashboard integration; exclude pending
   from totals.
6. **`SourceMark`** on `TxRow` + "View original SMS" in the Edit modal.
7. **Automation settings section** + master toggle + `PermissionRow` + the
   contextual permission flow.
8. **Sub-screens** — allowlist editor → routes (basic) → parsing rules → ignored
   viewer → re-process (in that order of value).
9. **iOS hide-pass** — gate every surface; verify the app is pure Phase 1 on iOS.
10. **States + a11y + reduce-motion polish**, then the first-run safety toast.

---

### Open UI decisions (quick to answer)
1. **Source segmented control in Phase 2:** hide Notifications/Both entirely, or
   show them disabled with a "Phase 4" tag? (Recommend: hide — avoids dead UI.)
2. **Pending banner placement:** above summary cards (shown) vs. a slim sticky
   strip under the header? (Above-cards reads as more urgent.)
3. **Empty-category soft-block vs. allow:** confirm we want *override-allowed*
   soft-block in Phase 2 (recommended — before routes exist, forcing a category
   on every card is friction).

# Offline Ledger MVP — Phase 1 (Expanded Spec)

> Companion to `phase1.md`. This document expands the original plan into an
> implementation-ready specification: concrete tech decisions, a hardened DB
> schema, the full DAO surface, every screen's behavior, validation/edge cases,
> a complete feature checklist, and an explicit out-of-scope list so Phase 1
> stays small and shippable.

---

## 0. Guiding Principles

1. **Offline-first, no network.** Phase 1 has zero server calls, zero auth, zero
   sync. Everything lives in on-device SQLite. The app must work in airplane mode.
2. **Speed of entry is the product.** The single most important metric is
   "taps + seconds to log a transaction." Target: **< 5 seconds, < 5 taps** for
   a typical debit with a known category.
3. **Data integrity over features.** A normalized relational schema with real
   foreign keys and cascade deletes. No orphaned junction rows, ever.
4. **Clean export is the deliverable.** The CSV is the bridge to the user's
   Google Sheets pipeline — it must be deterministic, escaped correctly, and
   stable in column order.
5. **Boring, well-understood tech.** No experimental libraries. Everything below
   is mainstream in the Expo ecosystem.

---

## 1. Tech Stack (Concrete Decisions)

Since the app is being scaffolded with **Expo**, lock these in:

| Concern | Choice | Rationale |
| :--- | :--- | :--- |
| Framework | **Expo (SDK 52+) + TypeScript** | Managed workflow, OTA-friendly, batteries included |
| Router/Nav | **TBD after scaffold** — Expo Router if default template; React Navigation if blank template | Decide at scaffold time; screen specs below are router-agnostic |
| Database | **`expo-sqlite`** (new async API: `openDatabaseAsync`) | First-party, no native linking, supports WAL + FKs |
| State | **Zustand** | Lighter than Redux, less boilerplate than Context-for-everything |
| List rendering | **`@shopify/flash-list`** | Smooth virtualized ledger; falls back to `FlatList` if needed |
| File write/share | **`expo-file-system`** + **`expo-sharing`** | Write CSV to cache dir, then open the native share sheet |
| IDs | **`expo-crypto` `randomUUID()`** or `uuid` v4 | Stable UUID primary keys |
| Dates | **`date-fns`** | Month boundaries, formatting, no heavy moment.js |
| Forms | Local component state (no form lib needed at this scale) | Keep the modal lean |
| Icons | **`@expo/vector-icons`** | Bundled with Expo |

> **Decision note:** Prefer Expo Router if the app was created with the default
> template (it ships with it). If you scaffolded the "blank" template, plain
> React Navigation is fine — the screen specs below are router-agnostic.

---

## 2. Database Layer

### 2.1 Pragmas (run once on open, before any query)

```sql
PRAGMA journal_mode = WAL;     -- concurrent reads, fewer locks
PRAGMA foreign_keys = ON;      -- REQUIRED: off by default in SQLite!
```

> ⚠️ **Critical:** SQLite disables FK enforcement by default. Without
> `PRAGMA foreign_keys = ON` your `ON DELETE CASCADE` does nothing and you'll get
> orphaned `transaction_tags` rows. Set it on every connection open.

### 2.2 Hardened Schema

The original schema is good. Additions below (marked **NEW**) make it robust and
future-proof without bloating Phase 1.

#### `profiles`
| Column | Type | Constraints |
| :--- | :--- | :--- |
| `id` | TEXT | PRIMARY KEY (UUID) |
| `name` | TEXT | NOT NULL UNIQUE |
| `is_default` | INTEGER | **NEW** — 0/1, exactly one default profile |
| `created_at` | INTEGER | **NEW** — epoch ms |

#### `categories`
| Column | Type | Constraints |
| :--- | :--- | :--- |
| `id` | TEXT | PRIMARY KEY (UUID) |
| `name` | TEXT | NOT NULL UNIQUE |
| `color` | TEXT | **NEW** — hex string for the dashboard chart/legend |
| `icon` | TEXT | **NEW** — optional icon name (`@expo/vector-icons`) |
| `created_at` | INTEGER | **NEW** — epoch ms |

#### `tags`
| Column | Type | Constraints |
| :--- | :--- | :--- |
| `id` | TEXT | PRIMARY KEY (UUID) |
| `name` | TEXT | NOT NULL UNIQUE COLLATE NOCASE | (so "Zomato" == "zomato") |
| `created_at` | INTEGER | **NEW** — epoch ms |

#### `transactions`
| Column | Type | Constraints |
| :--- | :--- | :--- |
| `id` | TEXT | PRIMARY KEY (UUID) |
| `profile_id` | TEXT | NOT NULL, FK → `profiles(id)` ON DELETE RESTRICT |
| `category_id` | TEXT | FK → `categories(id)` ON DELETE SET NULL (nullable) |
| `amount` | REAL | NOT NULL, CHECK (`amount` > 0) — store magnitude, sign comes from `type` |
| `type` | TEXT | NOT NULL CHECK (`type` IN ('DEBIT','CREDIT')) |
| `timestamp` | INTEGER | NOT NULL (epoch ms) |
| `note` | TEXT | nullable |
| `created_at` | INTEGER | **NEW** — epoch ms (audit / "recently added") |
| `updated_at` | INTEGER | **NEW** — epoch ms (bumped on edit) |

> **Design choices:**
> - `amount` is always a **positive magnitude**; whether it adds or subtracts is
>   derived from `type`. Avoids sign-confusion bugs in totals and CSV.
> - `category_id` is **nullable** with `ON DELETE SET NULL` so deleting a category
>   doesn't destroy historical transactions — they become "Uncategorized."
> - `profile_id` uses `ON DELETE RESTRICT` so you can't delete a profile that
>   still has transactions (forces an explicit reassignment/cleanup decision).

#### `transaction_tags` (junction)
| Column | Type | Constraints |
| :--- | :--- | :--- |
| `transaction_id` | TEXT | NOT NULL, FK → `transactions(id)` ON DELETE CASCADE |
| `tag_id` | TEXT | NOT NULL, FK → `tags(id)` ON DELETE CASCADE |
| | | **PRIMARY KEY (`transaction_id`, `tag_id`)** — prevents dup tagging |

### 2.3 Indexes (performance)

```sql
CREATE INDEX idx_tx_timestamp   ON transactions(timestamp DESC);   -- ledger sort
CREATE INDEX idx_tx_profile     ON transactions(profile_id);
CREATE INDEX idx_tx_category    ON transactions(category_id);
CREATE INDEX idx_txtags_tag     ON transaction_tags(tag_id);
CREATE INDEX idx_txtags_tx      ON transaction_tags(transaction_id);
```

### 2.4 Schema Versioning / Migrations

- Use `PRAGMA user_version` to track schema version.
- A `migrate(db)` function applies ordered migration steps (`v0 → v1 → …`).
- Even in Phase 1, build the migration runner now — it costs little and saves
  pain when Phase 2 (SMS/LLM) adds columns.

### 2.5 Seeding (first launch)

On a fresh DB:
1. Insert a **default profile** (`name: "Personal"`, `is_default: 1`).
2. Insert a **starter category set** (configurable): Food, Transport, Groceries,
   Bills, Shopping, Health, Entertainment, Income, Misc — each with a default
   color.
3. Tags start empty (created on demand from the modal).

---

## 3. Data Access Object (DAO) — Full Surface

All functions are `async`, parameterized (never string-concatenate SQL), and wrap
multi-statement writes in a transaction (`db.withTransactionAsync`).

### Profiles
- `listProfiles(): Promise<Profile[]>`
- `createProfile(name): Promise<Profile>`
- `renameProfile(id, name): Promise<void>`
- `setDefaultProfile(id): Promise<void>` (unsets others atomically)
- `deleteProfile(id): Promise<void>` (throws if it has transactions — RESTRICT)

### Categories
- `listCategories(): Promise<Category[]>`
- `createCategory(name, color?, icon?): Promise<Category>`
- `updateCategory(id, fields): Promise<void>`
- `deleteCategory(id): Promise<void>` (transactions become Uncategorized)

### Tags
- `listTags(): Promise<Tag[]>`
- `searchTags(query): Promise<Tag[]>` (autocomplete, `LIKE` + limit)
- `findOrCreateTag(name): Promise<Tag>` (case-insensitive dedupe)

### Transactions (the core)
- `createTransaction(input): Promise<string>` — inserts the row **and** its tag
  junction rows in one DB transaction; `findOrCreate`s any new tags. Returns id.
- `updateTransaction(id, input): Promise<void>` — updates fields, **diffs tags**
  (delete removed junction rows, insert new ones), bumps `updated_at`.
- `deleteTransaction(id): Promise<void>` — cascade handles junction rows.
- `getTransaction(id): Promise<TransactionWithTags | null>`
- `fetchTransactionsWithTags(opts): Promise<TransactionWithTags[]>`
  - `opts`: `{ profileId?, month?, categoryId?, type?, limit?, offset? }`
  - JOINs categories, aggregates tags via `GROUP_CONCAT` (or a second query +
    in-memory stitch — see note below). Sorted by `timestamp DESC`.
  - Supports **pagination** (limit/offset) so the ledger stays fast at 10k+ rows.

> **Tag aggregation note:** `GROUP_CONCAT(tags.name)` is simplest but you lose
> tag IDs and ordering control. Alternative: fetch transactions page, then one
> `SELECT … WHERE transaction_id IN (…)` for tags, stitch in JS. Pick the second
> approach for the editable modal (needs tag IDs); `GROUP_CONCAT` is fine for the
> list rows and CSV.

### Aggregations (dashboard)
- `getMonthlyTotals(profileId, month): Promise<{ income, expense, net }>`
- `getSpendByCategory(profileId, month): Promise<{ categoryId, name, color, total }[]>`
  (DEBIT only, grouped, sorted desc)
- `getMonthRange(): Promise<{ minTs, maxTs }>` (to drive a month switcher)

### Export
- `exportMonthlyCSV(profileId, month): Promise<string>` — see §6.

---

## 4. State Management (Zustand)

Keep stores thin; SQLite is the source of truth, the store is a cache + UI state.

- **`useLedgerStore`** — current `profileId`, current `month` (selected period),
  cached transaction page, `refresh()` action that re-queries the DAO.
- **`useMetaStore`** — cached `categories`, `tags`, `profiles` (loaded once,
  invalidated on create/edit). Powers the modal pickers without re-querying.
- **`useDraftStore`** (optional) — in-progress "Add Transaction" draft so an
  accidental dismiss doesn't lose input.

Pattern: components call DAO functions, then call `store.refresh()` /
invalidate the relevant slice. No optimistic magic in Phase 1 — DB writes are
fast enough locally.

---

## 5. UI / Screen Specifications

Navigation: **Bottom Tabs** = Dashboard, Ledger, Settings. The Add/Edit
Transaction screen is a **modal** presented over any tab.

### 5.1 Dashboard (Tab 1)
**Purpose:** at-a-glance monthly health.
- **Header:** Profile switcher (if >1 profile) + **Month switcher** (← June 2026 →).
- **Summary cards:** Income (CREDIT), Expense (DEBIT), Net — for selected month.
- **Category breakdown:** horizontal bar list or simple donut — spend per category
  with color, amount, and % of total. Tap a category → Ledger filtered to it.
- **Empty state:** friendly prompt to add the first transaction.
- **FAB:** bottom-right, opens Add Transaction modal. Present on Dashboard + Ledger.

### 5.2 Ledger (Tab 2) — Main Feed
**Purpose:** browse/search/edit history.
- **List:** `FlashList`, virtualized, `timestamp DESC`, **grouped by day** with
  sticky date headers ("Today", "Yesterday", "Jun 25").
- **Row:** left = category icon/color + name + tags (horizontally scrolling chips);
  right = signed amount (red DEBIT / green CREDIT) + time. Note shown as subtitle
  if present.
- **Interactions:**
  - Tap row → Edit modal (prefilled).
  - **Swipe-left → Delete** with confirm + undo toast. Cascade removes junction rows.
  - (Optional) swipe-right → duplicate (fast re-entry of recurring spend).
- **Filters (lightweight):** month, type (All/Debit/Credit), category, free-text
  search over `note`. A simple top filter bar; nothing heavy.
- **Pagination:** infinite scroll via `onEndReached` → DAO limit/offset.
- **Empty / no-results states.**

### 5.3 Add / Edit Transaction (Modal) — **The Critical Screen**
**Purpose:** log a transaction in seconds. Same component for create + edit
(`mode` + optional `transactionId`).

Field order optimized for speed:
1. **Amount** — large display + **custom numeric keypad** (decimal, backspace).
   Auto-focus on open. This is the first and most prominent element.
2. **Type** — segmented control DEBIT / CREDIT (default **DEBIT**). Color-coded.
3. **Category** — horizontal chip selector or bottom-sheet picker; "+ New
   category" inline. Remembers last-used as default.
4. **Tags** — multi-select autocomplete; type to filter, Enter to add new
   (`findOrCreate`), chips for selected, X to remove.
5. **Profile** — picker, defaults to current/default profile (hidden if only one).
6. **Date/Time** — defaults to **now**; tappable to change (native date/time
   picker). Most entries keep "now," so it's secondary.
7. **Note** — optional single-line/multiline text.

- **Primary action:** "Save" (and on create, optional **"Save & Add Another"** to
  keep logging without dismissing — great for batch entry).
- **Validation (inline, non-blocking until save):**
  - amount > 0 and parses as a number;
  - type selected;
  - profile selected;
  - category optional, tags optional, note optional.
- **Edit mode extras:** Delete button; tag diffing on save.
- **Dismiss safety:** confirm discard if the draft is dirty.

### 5.4 Settings (Tab 3)
- **Export CSV** → month picker → generate → share sheet (the headline feature).
- **Manage Categories** (CRUD + color/icon).
- **Manage Tags** (rename/merge/delete; show usage count).
- **Manage Profiles** (CRUD, set default).
- **Data:** transaction count, DB size; (optional) "wipe all data" with double
  confirm; (optional) export full backup.
- **About / version.**

---

## 6. Core Feature: CSV Export (Data Offload)

This is the contract with the user's Google Sheets script — get it exactly right.

### 6.1 Behavior
1. Query all transactions for `(profileId, month)`, JOIN category name, aggregate
   tags into a **single comma-separated string per row** (semicolon-separated is
   safer — see escaping).
2. Generate CSV text with a fixed header row and stable column order.
3. Write to `FileSystem.cacheDirectory` as `ledger-<profile>-<YYYY-MM>.csv`.
4. Open `Sharing.shareAsync(uri)` → user sends to Drive/Sheets/email.

### 6.2 Column Schema (stable order)
```
date,time,type,amount,signed_amount,category,tags,note,profile,transaction_id
```
- `date` → `YYYY-MM-DD`, `time` → `HH:mm` (24h) — sheet-friendly, sortable.
- `amount` → positive magnitude; `signed_amount` → negative for DEBIT, positive
  for CREDIT (lets the Sheet SUM directly).
- `tags` → joined with `; ` (semicolon) to avoid clashing with the CSV comma.
- `transaction_id` → stable key for dedupe on re-import.

### 6.3 Escaping rules (don't skip)
- Wrap any field containing `,`, `"`, or a newline in double quotes.
- Escape embedded `"` by doubling it (`"` → `""`).
- Prefix the file with **UTF-8 BOM** (`﻿`) so Sheets/Excel read special
  characters (₹, accents) correctly.
- Mitigate **CSV injection**: if a field starts with `= + - @`, prefix a `'` (or
  a space) so spreadsheets don't execute it as a formula.

### 6.4 Edge cases
- Empty month → still produce a header-only CSV (clear signal, not an error).
- Very large months → stream/build in chunks; don't hold giant strings if avoidable.

---

## 7. Cross-Cutting Concerns

- **Currency/locale:** **INR (₹) locked in.** Store raw REAL; format with `₹`
  prefix + Indian grouping (1,00,000) in the UI; round to 2 dp. Storage stays
  locale-agnostic (no currency column — single-currency by design in Phase 1).
- **Timezone:** store epoch **ms** (UTC); compute month boundaries in the device's
  local timezone via `date-fns` so "June" matches what the user sees.
- **Theming:** light/dark via the system; define a token palette early.
- **Accessibility:** large tap targets (keypad), labels on icon-only buttons,
  dynamic type respect.
- **Error handling:** wrap DAO calls; surface DB errors as toasts, never crash on
  a failed insert. Log to console in dev.
- **Performance budget:** ledger smooth at 10k+ rows (FlashList + indexes +
  pagination); modal open < 100ms.
- **Empty/loading/error states** designed for every screen (not an afterthought).

---

## 8. Recommended Folder Structure

```
logger/
├── app/                      # Expo Router routes (or src/screens if RN Nav)
│   ├── (tabs)/
│   │   ├── index.tsx         # Dashboard
│   │   ├── ledger.tsx        # Ledger
│   │   └── settings.tsx      # Settings
│   ├── transaction/
│   │   └── [id].tsx          # Add/Edit modal (id="new" for create)
│   └── _layout.tsx           # Tab + modal navigators, DB provider
├── src/
│   ├── db/
│   │   ├── client.ts         # openDatabaseAsync, pragmas
│   │   ├── schema.sql.ts     # CREATE TABLE + indexes as strings
│   │   ├── migrations.ts     # user_version runner
│   │   └── seed.ts           # default profile/categories
│   ├── dao/
│   │   ├── profiles.ts
│   │   ├── categories.ts
│   │   ├── tags.ts
│   │   ├── transactions.ts
│   │   └── stats.ts
│   ├── store/
│   │   ├── ledgerStore.ts
│   │   └── metaStore.ts
│   ├── features/
│   │   ├── dashboard/        # cards, category bar chart
│   │   ├── ledger/           # row, day-group header, swipe actions
│   │   └── transaction-form/ # keypad, type toggle, tag input, pickers
│   ├── components/           # shared UI (Button, Chip, Sheet, EmptyState)
│   ├── lib/
│   │   ├── csv.ts            # build + escape + BOM + injection guard
│   │   ├── export.ts         # FileSystem write + Sharing
│   │   ├── date.ts           # month range, formatting
│   │   └── money.ts          # format/parse currency
│   ├── types/                # Profile, Category, Tag, Transaction, …
│   └── theme/                # tokens, colors, typography
├── assets/
└── app.json / tsconfig.json / package.json
```

---

## 9. Master Feature Checklist (Phase 1 Definition of Done)

### Data layer
- [ ] `expo-sqlite` connection w/ WAL + `foreign_keys = ON`
- [ ] All 5 tables created with constraints, checks, cascade/restrict/set-null
- [ ] Indexes created
- [ ] `user_version` migration runner
- [ ] First-launch seed (default profile + starter categories)
- [ ] Full DAO (profiles, categories, tags, transactions, stats, export)
- [ ] All writes parameterized + transactional where multi-statement

### Add/Edit transaction
- [ ] Custom numeric keypad, auto-focus amount
- [ ] DEBIT/CREDIT segmented control (default DEBIT)
- [ ] Category selector + inline create
- [ ] Tag autocomplete multi-select + create-on-the-fly (case-insensitive dedupe)
- [ ] Profile picker (defaults to default profile)
- [ ] Date/time picker (defaults to now)
- [ ] Optional note
- [ ] Validation (amount > 0, type, profile)
- [ ] Save / Save & Add Another / Delete (edit)
- [ ] Tag diffing on edit; dirty-discard confirm

### Ledger
- [ ] Virtualized list (FlashList), `timestamp DESC`
- [ ] Day-grouped sticky headers
- [ ] Row: category, tags, signed colored amount, note, time
- [ ] Tap → edit; swipe → delete (confirm + undo, cascades)
- [ ] Filters: month, type, category, note search
- [ ] Pagination / infinite scroll
- [ ] Empty + no-results states

### Dashboard
- [ ] Month + profile switcher
- [ ] Income / Expense / Net cards
- [ ] Spend-by-category breakdown (color, %, tap-to-filter)
- [ ] FAB → add modal
- [ ] Empty state

### Settings
- [ ] Export CSV (month picker → share sheet)
- [ ] Manage categories (CRUD + color)
- [ ] Manage tags (rename/merge/delete + usage count)
- [ ] Manage profiles (CRUD + set default)
- [ ] Data summary + version

### Export
- [ ] Stable column schema + header
- [ ] Correct CSV escaping (quotes, commas, newlines)
- [ ] UTF-8 BOM + CSV-injection guard
- [ ] Signed amount column
- [ ] Empty-month = header-only file
- [ ] Write to cache + native share

### Cross-cutting
- [ ] INR formatting + 2dp rounding
- [ ] Local-timezone month boundaries
- [ ] Light/dark theme tokens
- [ ] Toast-based error handling (no crashes)
- [ ] Loading/empty/error states everywhere

---

## 10. Explicitly OUT of Scope (deferred to later phases)

To keep Phase 1 shippable, these are **not** built now:
- ❌ SMS reading / parsing (Phase 2)
- ❌ LLM categorization / auto-tagging (Phase 2)
- ❌ Any network/server/cloud sync or auth
- ❌ Budgets, recurring-transaction automation, reminders
- ❌ Multi-currency, FX conversion
- ❌ Charts beyond the simple category breakdown
- ❌ Attachments/receipts (images)
- ❌ Encryption at rest (note: consider SQLCipher in a later phase)

---

## 11. Suggested Build Order (so each step is testable)

1. **DB foundation:** client + pragmas + schema + migrations + seed. Verify with
   a throwaway query.
2. **Types + DAO:** implement and unit-smoke-test each function against a seeded DB.
3. **Navigation shell:** tabs + modal route wired, empty screens.
4. **Add Transaction modal:** the keypad + create path first (it generates data
   to view).
5. **Ledger:** list + edit + delete on top of real data.
6. **Dashboard:** aggregations once data exists.
7. **Settings + CSV export:** the headline offload feature.
8. **Polish:** empty/error states, theming, a11y, perf pass at scale.

---

### Locked decisions
1. **Router:** decide at scaffold time (Expo Router if default template, React Navigation if blank).
2. **Currency:** ₹ INR — locked in. Indian grouping, 2 dp.

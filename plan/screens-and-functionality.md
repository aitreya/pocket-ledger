# Logger — Screens & Functionality (Design Handoff)

This document catalogs the **current, as-built** functionality of every screen in the
app, read directly from the source under `src/`. It is written for a design tool/
designer with no prior context on the codebase, as a handoff for a visual redesign.

It deliberately documents **content, data, states, and interactions** — not current
visual styling (colors, spacing, exact typography, pixel layout). Structural/behavioral
patterns ("a bottom sheet slides up," "a swipeable row," "a segmented control") are
included because they're behavior, not decoration; the redesign is free to reinterpret
how each of those looks.

**Settings is intentionally excluded** — the user is covering it in a separate pass.
Anything that today only lives inside Settings (the Automation toggle section, CSV
Import) is called out briefly in §16 so nothing is silently lost, but isn't detailed.

Where the shipped code diverges from what `plan/*.md` describes, this doc follows the
**shipped code** and flags the divergence — the plan docs describe intent at various
points in time and are not all still accurate.

---

## Table of Contents

1. [Navigation Map](#1-navigation-map)
2. [Core Concepts & Vocabulary](#2-core-concepts--vocabulary)
3. [Shared Components & Interaction Patterns](#3-shared-components--interaction-patterns)
4. [Dashboard](#4-dashboard-tab-1)
5. [Ledger](#5-ledger-tab-2)
6. [Transaction Detail / Add-Edit](#6-transaction-detail--add-edit-modal)
7. [Manage → Categories](#7-manage--categories)
8. [Manage → Tags](#8-manage--tags)
9. [Manage → Profiles](#9-manage--profiles)
10. [Manage → Accounts](#10-manage--accounts)
11. [Automation → Merchant Map](#11-automation--merchant-map)
12. [Automation → Sender Allowlist](#12-automation--sender-allowlist)
13. [Automation → Parsing Rules](#13-automation--parsing-rules)
14. [Automation → Ignored Messages](#14-automation--ignored-messages)
15. [Global Overlay: Review Popup](#15-global-overlay-review-popup)
16. [Out of Scope / Not Yet Built](#16-out-of-scope--not-yet-built)

---

## 1. Navigation Map

**Root stack** (`src/app/_layout.tsx`) — a native Stack, header shown by default
(surface background, no shadow), overridden per screen:

| Route | Presentation | Header |
| :--- | :--- | :--- |
| `(tabs)` | default | hidden (tab bar has its own) |
| `transaction/[id]` | **modal**, slide from bottom | hidden — screen draws its own header |
| `manage/categories` | pushed | "Categories" |
| `manage/tags` | pushed | "Tags" |
| `manage/profiles` | pushed | "Profiles" |
| `manage/accounts` | pushed | "Accounts" |
| `automation/sender-allowlist` | pushed | "Sender allowlist" |
| `automation/routes` | pushed | "Merchant Map" |
| `automation/parsing-rules` | pushed | "Parsing rules" |
| `automation/ignored` | pushed | "Ignored messages" |

**Tab bar** (`(tabs)/_layout.tsx`) — 3 tabs, always visible:

1. **Dashboard** (`index`) — pie-chart icon. Shows a numeric badge (Android only,
   capped at "99+") equal to the pending-review count.
2. **Ledger** — receipt icon.
3. **Settings** — gear icon. *(out of scope in this document)*

**Global overlay — Review Popup.** Not a route: a full-screen transparent `Modal`
mounted at the very root of the app (sibling to the navigation stack, in
`_layout.tsx`), shown whenever a global store flag (`reviewStore.popupVisible`) is
true. It has no URL/back-button semantics of its own. Entry points:
- Automatically whenever the app returns to the foreground (or cold-starts) and the
  pending-review count is greater than zero (Android only — SMS ingestion is Android-only today).
- Tapping the **Pending banner** on the Dashboard.
- Indirectly via the Dashboard tab's badge (same underlying pending count).

**Reaching the four Automation screens today:** all four (`Merchant Map`, `Sender
allowlist`, `Parsing rules`, `Ignored messages`) are pushed stack routes, but the only
place in the current UI that links to them is the Automation section inside
**Settings** (out of scope here — see §16). This document still fully specs the four
destination screens since they're substantial and in-scope; just note that their entry
point today sits inside the excluded screen.

**Cross-screen deep links** (query params, not full routes):
- Ledger accepts `categoryId`, `accountId`, `type` params to arrive pre-filtered.
  Used by: Dashboard's category bars (→ Ledger filtered to that category + `DEBIT`),
  Dashboard's "See all" (→ Ledger, unfiltered), Manage → Accounts' row tap (→ Ledger
  filtered to that account).
- The Add-transaction modal (`transaction/[id]` with `id="new"`) is reachable from
  every screen with a FAB, and from the Dashboard's and Ledger's empty-state CTAs.
  (The onboarding plan doc describes a "Log my first one" CTA that opens this modal
  directly from a "Ready" screen — that onboarding flow doesn't exist; see §16.)

---

## 2. Core Concepts & Vocabulary

Terms used throughout the screens below:

- **Profile** — a named ledger workspace (e.g. "Personal", "Business"). Every
  transaction belongs to exactly one profile; exactly one profile is marked default.
  Profile pickers/fields are **hidden throughout the app whenever only one profile
  exists** — they only appear once a second profile is created.
- **Account** — lightweight bank/card attribution: a bank name + last 4 digits, an
  optional type (Savings / Current / Credit Card / Wallet / Other), and an optional
  nickname. No balances are tracked — accounts exist purely to group and label
  transactions. Created automatically the first time an SMS transaction carries last-4
  digits (attributed by bank name derived from the sender), or manually.
- **Category** — name + color + icon; group spend. Deleting a category sets its past
  transactions' category to null ("Uncategorized") rather than deleting them.
- **Tag** — freeform, case-insensitive, many-to-many label on transactions, created
  inline wherever tags are edited (autocomplete existing + "Create '...'").
- **Source: MANUAL vs AUTO** — MANUAL transactions are typed in directly. AUTO
  transactions originate from a parsed bank SMS; they retain a link to the original
  message (viewable, collapsed, wherever the transaction is shown in detail) and a
  parser confidence score.
- **Merchant Route ("Merchant Map")** — a rule that maps a UPI ID (VPA) or a
  merchant-name pattern to a default category + tags + display label, used to
  pre-fill new AUTO transactions. `SEED` routes are built-in and read-only (pattern
  can't be edited, only disabled); `LEARNED` routes are created by the user (via the
  Review Popup's "Remember this merchant," the Ledger's "Map this merchant," or
  Merchant Map's own "Add rule") and are fully editable/deletable. Routes apply
  **forward-only** — creating or editing one never retroactively recategorizes past
  transactions.
- **UPI Class** — `BUSINESS` / `PERSONAL` / `UTILITY` / `GOVERNMENT` / `UNKNOWN`,
  a classification of a UPI ID that drives default routing (e.g. personal transfers
  vs. utility bills) and is surfaced as a small badge (BIZ / P2P / UTIL / GOVT;
  nothing is shown for UNKNOWN).
- **Parsing Rule** — a sender pattern + a body regex (named capture groups for
  amount/merchant/last4/date/ref) that turns a raw bank SMS into a draft transaction.
  Distinct from Merchant Routes: parsing rules *extract* a transaction from text;
  routes *categorize* it afterward. `SEED` = built-in, `USER` = custom.
  This is the only genuinely technical/power-user screen in the app.
- **Raw message / pending review** — every ingested SMS is stored with a status
  (`NEW` → `IGNORED` | `PENDING` | `FAILED` → `COMMITTED`). Nothing from SMS is ever
  written to the ledger without passing through the Review Popup (§15) — there is no
  silent auto-commit path in the shipped code.
- **Excluded (from totals)** — a per-transaction flag. The transaction stays visible
  in the Ledger but is left out of monthly totals and category-spend breakdowns
  (e.g., for internal transfers that aren't real income/spend).

---

## 3. Shared Components & Interaction Patterns

Described once here; screen sections below reference these by name.

- **Screen** — the base wrapper every screen sits in (safe-area handling + a subtle
  full-bleed background wash). Not interactive.
- **AppHeader** — a sticky in-content header (used on Dashboard and Ledger only; other
  screens use the native stack header). Left slot defaults to a title, or can be
  replaced with custom content (Dashboard puts the profile switcher there); optional
  right slot (both screens put a `MonthSwitcher` there).
- **MonthSwitcher** — "‹ June 2026 ›". Arrows step one month at a time; tapping the
  label opens `MonthPickerSheet`.
- **MonthPickerSheet** — a bottom sheet: a year stepper (‹ 2026 ›) above a 12-cell
  month grid; tapping a month selects it and closes the sheet immediately.
- **BottomSheet** — the app's universal slide-up sheet primitive (drag handle, optional
  title, tap-backdrop-to-dismiss, keyboard-aware so it lifts above the software
  keyboard, capped at 85% of screen height with internal scrolling). Every
  "…Sheet"/"…Picker" component below is built on this.
- **FAB** — a circular floating add-button, bottom-right, present on every list-style
  screen that supports creating a new item; default icon is "+".
- **EmptyState** — centered emoji + title + optional subtitle + optional CTA button;
  used for every screen's zero-data state, each with screen-specific copy.
- **Skeleton** — a pulsing placeholder block/line, composed per-screen into
  screen-shaped loading skeletons (Dashboard and Ledger each define their own layout
  of skeleton blocks matching their populated layout).
- **Toast** — a bottom-anchored, auto-dismissing banner (3s, or 5s if it carries an
  action button), color-accented by type (success/error/info), with an optional
  action button (e.g. "Undo"). Only one toast shows at a time — a new one immediately
  replaces whatever is currently showing.
- **TxRow** — the transaction list row used on both Dashboard (non-swipeable variant)
  and Ledger (swipeable variant): a `CategoryIcon`, a title line (the transaction's
  note, falling back to its category name) with an "Excluded" badge when applicable,
  a secondary line (category · account · tags — category only shown here if a title
  is also shown, since otherwise the title line already is the category), and a
  trailing signed amount + time. In the Ledger, swiping left reveals a red "Delete"
  action; long-press starts the "Map this merchant" flow.
- **DayHeader** — sticky ledger section header: "TODAY" / "YESTERDAY" / "25 JUN 2026"
  on the left, that day's net (credits − debits, colored) on the right.
- **CategoryBar** — a tappable row used for the Dashboard's spend breakdown: color
  dot, name, amount, then a horizontal proportional bar (width relative to the
  largest category) with a percentage-of-total label.
- **CategoryIcon** — a rounded-square glyph: the category's icon on a tinted
  background of its color, or a small solid dot if no icon is set, or a default
  neutral swatch if no color/icon at all. Used in category rows/pickers and in `TxRow`.
- **CategoryPickerSheet** — the universal category chooser: an optional leading "No
  category" / "All categories" row, then every category (icon + name + checkmark if
  selected). Optionally (`allowCreate`) offers an inline "New category" flow (name +
  color-swatch picker) at the bottom — used everywhere a category is being *assigned*
  to something (transactions, routes, rules), but not in the Ledger's filter picker.
- **AccountPickerSheet** — analogous chooser for accounts: a "None"/"All accounts"
  row, then each account (name + type, checkmark if selected).
- **ProfilePickerSheet** — analogous chooser for profiles (icon + name + "Default"
  badge + checkmark).
- **FieldRow** — a tappable label/value row with a trailing chevron, used for every
  "tap to open a picker sheet" field (Category, Account, Profile, the date/time field).
  Can show a leading color dot (used for category) and a "muted" style when unset.
- **DateTimeField** — a `FieldRow` labeled "When" (or custom label) that opens, on
  Android, the native date dialog chained into the native time dialog; on iOS, a
  `BottomSheet` with an inline spinner date-time picker and a "Done" button.
- **TagInput** — chip-based multi-select with autocomplete: typed text filters
  existing tags (max 6 suggestions) and offers "Create '...'" when there's no exact
  match; Enter or tapping a suggestion adds it; backspace on an empty query deletes
  the most-recently-added chip; each chip has its own remove (✕).
- **Chip** — a generic selectable pill (optional leading color dot, optional trailing
  remove ✕). Reused for: Ledger's active-filter chips, tag chips, account-type
  selection, Merchant Map's tab bar, and the Import sheet's profile picker.
- **SegmentedControl** — a generic 2+ option switcher; individual segments can carry a
  semantic `activeColor` (Debit/Credit segments are tinted red/green wherever they
  appear).
- **Button** — 4 visual intents (primary / secondary / ghost / destructive), each
  supporting a loading spinner state and an optional leading icon.
- **UpiClassBadge** — the small BIZ/P2P/UTIL/GOVT badge described in §2; renders
  nothing for `UNKNOWN` or null.
- **SettingsToggleRow** — label + optional subtitle + a switch; used inside Settings
  and inside the Import sheet's "Skip duplicates" toggle.
- **SourceMark** — a small "✨ AUTO" pill component exists in the shared component
  library but **is not rendered anywhere in the current app** (not even on AUTO rows
  in `TxRow`). Worth deciding whether to design it in properly or drop it — today
  there is no at-a-glance visual distinction between a manually-typed and an
  SMS-sourced transaction in the Ledger.

---

## 4. Dashboard (tab 1)

**Route:** `(tabs)/index`. Always available; no params. This is the app's landing tab.

**Purpose:** at-a-glance monthly financial summary, plus fast entry points to add a
transaction, clear pending SMS review, and fix a repeatedly-miscategorized merchant.

### Layout (top to bottom)

- **Header:** left side shows the *current profile's name* (e.g. "Personal") as the
  title; a chevron-down and tap-to-open-`ProfilePickerSheet` behavior only appear once
  a second profile exists (single-profile users see a static, non-interactive name).
  Right side: `MonthSwitcher`.
- **Pull-to-refresh** wraps the whole body below the header.
- **Pending banner** (Android only, only rendered when the pending-review count > 0):
  an amber-tinted bar — hourglass icon, "N transaction(s) pending · ₹total", trailing
  chevron. Tap opens the Review Popup (§15).
- **Batch-suggestion card** (only when one is available — see below): a nudge card:
  💡 "You've seen **{merchant}** {N}× — map it once?", a dismiss ✕ in the corner,
  sub-line "Currently uncategorized.", and a CTA row "Map for all future ones →".
  - *Trigger logic:* the strongest candidate merchant with ≥3 AUTO, uncategorized
    transactions sharing the exact same title within the last 60 days.
  - Dismiss (✕) snoozes that specific merchant for 30 days (does not map it).
  - CTA opens `MapMerchantSheet` pre-filled for that merchant; saving (or the sheet's
    own save) also snoozes/clears the suggestion.
- **Loading state:** a skeleton shaped like the populated layout (one hero block, five
  line-items, one more block).
- **Empty state** (no income and no expense recorded in the selected month): 🧾
  "No transactions yet" / "Tap + to log your first transaction this month." / CTA
  "Add transaction".
- **Populated state:**
  - **Month summary hero card:** label "SPENT THIS MONTH", one large auto-shrinking
    figure (the month's total expense), a divider, then two supporting stats side by
    side: **Income** (credit-colored) and **Net** (colored green if ≥0, red if
    negative). Deliberately chart-free by current design intent (a comment in the
    component notes trends/breakdowns are meant for a *future* Insights screen — not
    built).
  - **"Spending" section** (only shown if the month has any category spend): up to the
    top 3 categories as `CategoryBar` rows by default, each tappable → Ledger filtered
    to that category + Debit; a "Show all / Show less" toggle appears only once there
    are more than 3 categories, expanding the full list in place.
    - If there's income this month but literally zero debit spend, this section is
      replaced by a single line: "No spending this month — only income."
  - **"Recent" section** (only if the month has any transactions): a header with a
    "See all" link (→ Ledger tab, unfiltered) and a card listing the 3 most recent
    transactions as non-swipeable `TxRow`s (tap → opens that transaction for editing).
- **FAB** (always present, bottom-right) → opens the Add-transaction modal.

### Sheets owned by this screen
`ProfilePickerSheet`, `MonthPickerSheet`, `MapMerchantSheet` (opened only via the
batch-suggestion CTA on this screen).

### States
Initial load (skeleton) · pull-to-refresh (spinner over existing content, non-blocking)
· empty month · "income-only" sub-state (spend section replaced by text) · normal
populated · the batch-suggestion nudge is an independent, dismissible overlay state on
top of any of the above.

### Data & formatting
- All money via Indian-grouped currency formatting: `₹` prefix, grouping like
  `₹12,34,567.00`, always 2 decimals. Net/income figures are explicitly signed (+/−).
- Month label format: "June 2026".
- Category share shown as a rounded whole-number percentage.
- "Spending" is debit-only by definition — income never appears in the category
  breakdown.

### Cross-links
→ Add/Edit transaction modal (§6) · → Ledger, filtered or unfiltered (§5) · → Review
Popup (§15) · → Map Merchant sheet (§11's sheet, reused here).

---

## 5. Ledger (tab 2)

**Route:** `(tabs)/ledger`. Accepts optional deep-link params `categoryId`,
`accountId`, `type` (`DEBIT`/`CREDIT`) that pre-apply as filters on mount.

**Purpose:** the full, searchable, filterable transaction history for the selected
month, with inline delete and merchant-mapping actions.

### Layout (top to bottom)

- **Header:** title "Ledger", right slot `MonthSwitcher`.
- **Search row:** a text search box (magnifying-glass icon, placeholder "Search…",
  a clear ✕ appears once text is entered; debounced 300ms before it actually filters)
  next to a filter button (an "options" icon that shows a small colored dot badge
  only when a **category or account** filter is active — the type filter and search
  text don't trigger this dot).
- **Type filter:** a 3-way `SegmentedControl` — All / Debit (red-tinted) / Credit
  (green-tinted).
- **Active-filter chips row** (only rendered when a category and/or account filter is
  active): a removable `Chip` per active filter (category shows its color dot + name;
  account shows its display name); tapping the chip body reopens that filter's picker,
  tapping its ✕ clears just that filter.
- **List:** a sectioned list grouped by day, sticky day headers (`DayHeader`: "TODAY" /
  "YESTERDAY" / "25 JUN 2026" + that day's net). Rows are swipeable `TxRow`s.
  - **Infinite scroll:** loads 50 transactions at a time; reaching near the bottom
    (40% threshold) loads the next page, showing a small spinner in the list footer
    while doing so.
- **Empty states:**
  - No filters/search active: 🧾 "Nothing logged this month" / CTA "Add transaction".
  - Filters/search active but no matches: 🔍 "No matches" / "Try widening or clearing
    your filters." / CTA "Clear filters".
- **Loading state:** 7 fake rows (icon block + two text-line placeholders + amount/time
  placeholders).
- **FAB** → Add-transaction modal.

### Interactive elements & outcomes

- **Tap a row** → opens that transaction in the edit modal (§6).
- **Long-press a row** → "Map this merchant" flow: derives a UPI ID / normalized
  merchant name from the original SMS (if this is an AUTO row) or from the note text
  otherwise; if nothing mappable is found, shows an info toast ("No merchant to map on
  this transaction.") and stops; otherwise opens `MapMerchantSheet` pre-filled with
  whatever was derived (title, category, tags already on the transaction).
- **Swipe left on a row** → reveals a red "Delete" action. Tapping it deletes
  immediately (optimistic — the row disappears right away) and shows a "Transaction
  deleted" toast with an **Undo** action (re-creates an equivalent transaction) or, on
  a failed delete, an error toast and a full reload to resync.
- **Tap the filter button** → opens a `BottomSheet` with two rows (Category — shows
  current selection or "All"; Account — same) and, only when any filter is currently
  active, a destructive "Clear filters" row beneath a divider. Each row opens the
  respective picker sheet directly.
- **Category/Account chips, filter sheet rows** → `CategoryPickerSheet` (no
  create-inline here) / `AccountPickerSheet` ("All accounts" as the none-option).
- **Month label tap** → `MonthPickerSheet`.

### Data & formatting
Same currency/date conventions as Dashboard. Each row's secondary line composes
category (only alongside a title), account display name, and tag names, joined with
" · ".

### Cross-links
→ Transaction detail/edit (§6) · → Map Merchant sheet (§11) · receives deep links from
Dashboard (category tap) and Manage → Accounts (row tap).

---

## 6. Transaction Detail / Add-Edit (modal)

**Route:** `transaction/[id]`, presented as a **modal** sliding up from the bottom,
with its own in-screen header (not the native stack header). `id="new"` for creating;
any other id loads and edits that transaction.

**Reached from:** every FAB, the Dashboard/Ledger empty-state CTAs, and tapping any
`TxRow` anywhere (Dashboard's Recent list, Ledger).

### Layout (top to bottom)

- **Custom header:** ✕ close (left) · "Add" or "Edit" (center title) · "Save" text
  button (right; grayed out/disabled until the amount is > 0 and a profile is set).
- **Loading state** (edit only, while the existing transaction is fetched): a centered
  spinner, nothing else rendered yet.
- **Debit/Credit** `SegmentedControl` (colored) at the top of the form.
- **Amount entry:** large ₹-prefixed numeric input (decimal keypad; auto-focused when
  adding new, not when editing), colored to match the Debit/Credit selection once
  non-zero. Directly beneath it, a live one-line summary: "*{category name or "No
  category"}* · *N tag(s)*".
- **Fields card:**
  - **Title** — freeform text input (placeholder "What's this for? (e.g. merchant)").
    This is the transaction's `note` — it's what's shown as the primary line
    everywhere else in the app (falling back to the category name if left blank).
  - **Category** — `FieldRow` → `CategoryPickerSheet` (inline-create allowed).
  - **Tags** — `TagInput`.
  - **When** — `DateTimeField` (date + time).
  - **Profile** — `FieldRow` → `ProfilePickerSheet`, **only rendered when more than
    one profile exists.**
  - **Account** — `FieldRow` (shows "None" muted when unset) → `AccountPickerSheet`.
  - **"Exclude from totals"** toggle, with subtext explaining it stays in the ledger
    but drops out of summaries/category spend.
  - **"Update the rule too"** toggle — conditionally rendered *only* when: this is an
    edit of an AUTO transaction that was originally matched by a Merchant Route, *and*
    the user has just changed its category away from that route's category. Subtext
    names the specific rule ("Re-point "{rule}" to this category for future
    transactions."). If left on and the transaction is saved, that Merchant Route's
    category/tags are updated to match.
- **Collapsible "Original SMS · {sender}"** box — only present for AUTO transactions
  with a linked message; collapsed by default (chevron + sender name), tap expands to
  show the verbatim message body.
- **Actions:**
  - Primary full-width **Save** button (mirrors the header's Save).
  - When **adding new**: secondary **"Save & add another"** — saves, then resets the
    form back to blank defaults (amount, title, tags, excluded flag, timestamp) while
    staying open, and shows a quick "Added ✓" toast, so a user can log several
    transactions back-to-back without re-opening the modal.
  - When **editing**: destructive **"Delete transaction"** button instead (confirm
    `Alert`: "Delete transaction? This can't be undone.").

### Behavior notes

- **Discard confirmation:** closing (✕) with unsaved changes triggers a native
  `Alert` — "Discard changes? Your edits won't be saved." (Keep editing / Discard).
  Closing with no changes made just navigates back silently.
- **"Sticky" last category:** the category chosen on the most recently saved *new*
  transaction becomes the pre-filled default for the *next* new transaction opened —
  in-memory only, resets on app restart.

### Cross-links
→ opens `CategoryPickerSheet` / `ProfilePickerSheet` / `AccountPickerSheet` inline ·
editing an AUTO row can reach back into Merchant Map data (the matched route) without
navigating away.

---

## 7. Manage → Categories

**Route:** `manage/categories`, pushed stack screen, native header "Categories".

**Purpose:** create, rename/recolor, and delete spending categories.

### Layout & interactions
- List of categories: `CategoryIcon` + name + a usage count (number of transactions
  using it). Tap any row → edit sheet.
- **Empty state:** 🏷️ "No categories" / "Add a category to organize your spending." /
  CTA "Add category".
- **FAB** → create sheet.
- **Create/Edit sheet:** name text input (autofocused when creating), a row of preset
  color swatches (tap to pick; the selected swatch gets a ring), a primary button
  ("Create category" / "Save changes", disabled until the name is non-empty), and —
  edit only — a ghost **"Delete category"** button.
- **Delete confirmation:** `Alert` titled `Delete "{name}"?`, body either states how
  many transactions will become "Uncategorized" or notes the category is unused.
- **Save failure** (duplicate name): `Alert` "Couldn't save — A category with that name
  may already exist."

### Data
Fields: name (unique), color (from a fixed preset palette), icon (not user-editable
here — icons come from presets elsewhere/seed data, this screen only lets you set
color), usage count (read-only, derived).

### Cross-links
Every category picker throughout the app (transactions, routes, rules, filters) reads
from this same list; edits here propagate everywhere immediately.

---

## 8. Manage → Tags

**Route:** `manage/tags`, native header "Tags".

**Purpose:** rename, merge, or delete tags. Tags themselves are only ever *created*
implicitly (by typing a new one into a `TagInput` elsewhere) — this screen has no
"create" affordance and no FAB.

### Layout & interactions
- List: bookmark icon + name + usage count. Tap → edit sheet.
- **Empty state:** 🔖 "No tags yet" / "Tags are created when you add them to a
  transaction." (no CTA).
- **Edit sheet, two modes:**
  - Default ("Edit tag"): rename text input + "Save changes"; a secondary "Merge into
    another tag" button (only shown if at least one other tag exists); a ghost
    "Delete tag" button.
  - "Merge into…" mode (entered via the button above): explanatory line ("'{tag}' will
    be merged into the tag you pick, then removed."), then a plain list of every other
    tag — tapping one immediately performs the merge and closes; a "Back" ghost button
    returns to edit mode without merging.
- **Delete confirmation:** `Alert` noting how many transactions will lose the tag, or
  that it's unused.
- **Rename failure** (duplicate name): `Alert` "Couldn't rename — A tag with that name
  may already exist."

### Cross-links
Merging/deleting here immediately affects every transaction, route, and rule that
referenced the tag.

---

## 9. Manage → Profiles

**Route:** `manage/profiles`, native header "Profiles".

**Purpose:** manage the ledger workspaces described in §2 — create, rename, delete,
and choose which one is default.

### Layout & interactions
- List rows: a radio button (● / ○) + name + a "Default" badge if applicable +
  chevron. **Tapping the radio button itself immediately sets that profile as default
  (no confirmation, no sheet).** Tapping the rest of the row body opens the edit sheet.
- **FAB** → create sheet.
- **Create/Edit sheet:** name input + "Create profile"/"Save changes"; edit-only:
  a secondary **"Set as default"** button (hidden if this profile already is
  default), and a ghost **"Delete profile"** button.
- **Delete confirmation:** plain `Alert` (title only, no body copy).
- **Delete failure:** surfaces as a toast — either the underlying reason if it
  mentions "only" (i.e., refusing to delete the last remaining profile), or a generic
  "This profile has transactions. Move or delete them first."
- **Side effect:** deleting the profile that's currently active in the app
  automatically reassigns the active profile to the default (or first remaining) one.

### Notable app-wide behavior
Every profile-related picker/field throughout the app (Dashboard header, transaction
modal, Import sheet) is **hidden** while only one profile exists, and only appears once
a second one is created here.

---

## 10. Manage → Accounts

**Route:** `manage/accounts`, native header "Accounts".

**Purpose:** view and label the lightweight bank/card accounts described in §2.

### Layout & interactions
- Hint line at top: "Tap an account to see its transactions, or edit it to set the
  type."
- **Empty state:** 🏦 "No accounts yet" / "Accounts appear automatically from bank SMS
  — or add one by hand." / CTA "Add account".
- Rows: card icon, display name (nickname if set, else "{Bank} ••{last4}"), a subtitle
  "{Type or 'No type set'} · N txn(s)". **Tapping the row body** navigates to the
  Ledger pre-filtered to that account. A **separate trailing edit-pencil icon** opens
  the edit sheet (kept distinct from the navigate action).
- **FAB** → create sheet.
- **Create sheet** (manual account, no existing bank SMS needed): Bank name + Last-4
  text inputs (numeric, max 4 digits) — both required to enable "Create account".
- **Edit sheet** (existing account — bank/last4 are fixed, shown as a read-only header
  line "{Bank} ••{last4}"): a row of selectable type `Chip`s (Savings / Current /
  Credit Card / Wallet / Other — tapping the already-selected chip deselects it back
  to "no type"), and a Nickname text input (optional; overrides the auto-generated
  display name when set). Edit-only extra buttons: secondary **"View transactions"**
  (closes the sheet, navigates to the filtered Ledger) and ghost **"Delete account"**.
- **Delete confirmation:** `Alert` warning that existing transactions "will stay but
  lose this account" (when the account has any).
- **Save failure:** generic toast "Couldn't save the account."

### Cross-links
→ Ledger, filtered by account · accounts are also auto-created from the Review Popup
when an AUTO transaction includes recognizable last-4 digits (§15).

---

## 11. Automation → Merchant Map

**Route:** `automation/routes`, native header **"Merchant Map"**. *(Entry point today:
Settings → Automation → "Merchant Map" — see §16.)*

**Purpose:** browse, search, and manage every Merchant Route (§2) — the rules that
auto-categorize future AUTO transactions.

### Layout & interactions
- **Search box** — matches against pattern, display name, or UPI ID (case-insensitive
  substring).
- **Tab chips** (horizontally scrollable): **All / UPI / Card / People / Seed.**
  - UPI = routes with a UPI ID set. Card = routes without one (merchant-name pattern
    rules). People = UPI-class `PERSONAL`. Seed = `source = SEED`.
- **Results, grouped into up to 3 sections** (only non-empty ones render, in this
  order): **LEARNED**, **PEOPLE**, **SEED** — each with a header showing the count.
- **Row anatomy:** `CategoryIcon` (by mapped category) · title (display name, or
  "Name this person" placeholder for an unnamed personal contact, or the raw
  UPI-ID/pattern as a last resort) with a 👤 prefix for personal contacts and a
  `UpiClassBadge` · a second line showing the raw UPI VPA when it differs from the
  title · a third line "→ {category} · #tag #tag · N hit(s)". Disabled routes render
  at reduced opacity. Tap any row → `RouteEditSheet`.
- **Empty state:** 🧭 "No rules yet" (or "No matches" if searching) — guidance to
  confirm a few transactions and turn on "Remember this merchant" to teach the app.
- **FAB** → `AddRuleSheet` (manual, pre-emptive rule creation).

### RouteEditSheet (editing an existing route)
- Provenance line: "seed"/"learned" · hit count · last-seen date.
- Category `FieldRow` (inline-create allowed) · Tags `TagInput`.
- Match-type `SegmentedControl` (Contains / Exact / Regex) — **hidden entirely** for
  UPI-keyed routes, since their "pattern" is just the fixed VPA.
- Pattern/UPI-ID text field — **read-only** (with an inline explanation) for `SEED`
  routes ("Seed rules can't be rewritten — disable instead.") and for UPI routes
  ("UPI key is fixed.").
- Display-name text field.
- Enabled switch.
- Inline **"🧪 Test a merchant"** tester: type any sample string, get a live verdict
  — matches → shows which category it would resolve to; no match; or a regex syntax
  error.
- Save button; a ghost **Delete** button for non-seed routes only, with a confirm
  `Alert` noting past hit count ("N past transactions used this rule — they won't
  change" or "Routes apply to future transactions only.").

### AddRuleSheet (new manual rule)
- Kind toggle: **UPI ID** vs **Merchant** (`SegmentedControl`).
- A single value text field (placeholder and validation differ by kind — a UPI ID
  must contain "@").
- Category `FieldRow` (inline-create) · Tags.
- Save, disabled until the value is valid for the selected kind.

---

## 12. Automation → Sender Allowlist

**Route:** `automation/sender-allowlist`, native header "Sender allowlist". *(Entry
point today: Settings → Automation.)*

**Purpose:** control which SMS senders are read at all, before any parsing happens.

### Layout & interactions
- Explanation text: messages are only read from listed senders; `*` is a wildcard
  (e.g. `*HDFCBK`); a keyword filter still applies on top of this list.
- **Add box:** Pattern text input (auto-uppercased), optional Label text input,
  "Add pattern" button (disabled until a pattern is entered).
- **List rows:** pattern (bold) + label (muted, if set) + an **Enabled** switch
  (toggles immediately) + a ✕ remove button (deletes immediately, no confirmation).
- There is no in-place edit of an existing pattern's text — only enable/disable or
  remove-and-re-add.

### Data
Fields: pattern (glob-style, unique), optional human label, enabled flag.

---

## 13. Automation → Parsing Rules

**Route:** `automation/parsing-rules`, native header "Parsing rules". *(Entry point
today: Settings → Automation.)* This is the most technical/power-user screen in the
app — effectively a small regex IDE for turning bank SMS into transactions.

### List view
- Hint text: "Rules turn a bank SMS into a transaction. Add your own for any bank the
  built-ins don't cover — paste a sample and it writes the rule for you."
- **"New rule"** button.
- Rows: rule label + subtext ("{sender pattern or 'any sender'} · {type mode}") + a
  small **"Built-in"/"Custom"** badge (`SEED` vs `USER`) + an **Enabled** switch
  (toggles immediately). Tapping the row body (not the switch) opens the editor.

### Rule editor
The editor **replaces the list screen in place** (a local component swap, not a new
route or sheet) with its own header: ✕ cancel · "New rule"/"Edit rule" title · "Save".

A **Simple / Advanced** `SegmentedControl` switches modes. New rules default to
Simple; editing an existing rule always opens in Advanced.

- **Simple mode:**
  - Paste-a-sample block: Sender and full message-Body text inputs (monospace),
    with an explicit privacy note ("nothing is sent anywhere").
  - **"Detect fields"** button (disabled until a body sample is pasted) — runs an
    auto-detector that fills in example values for Amount / Account-or-card-last-4 /
    Date / Title-merchant, guesses a sender pattern and transaction type, and proposes
    a rule name.
  - Those 4 example-value fields remain individually editable; editing any of them
    live-regenerates the underlying regex and date formats.
  - Type `SegmentedControl` (Debit / Credit / Auto).
  - A live **"Result on your sample"** test card (see below).
- **Advanced mode:**
  - Sender pattern (glob, `|`-separated alternatives, empty = any sender).
  - Body regex (monospace, multiline; named-group syntax documented inline:
    `(?<amount>…) (?<merchant>…) (?<last4>…) (?<date>…) (?<ref>…)`; amount is
    mandatory).
  - Type `SegmentedControl`.
  - Merchant fallback text (used only when the regex has no `merchant` group).
  - Date formats (comma-separated date-fns tokens).
  - Priority number field (higher matches first; user rules default above built-ins).
  - Its own **"Test against a sample SMS"** card with independent sender/body inputs.
- **Shared live test-result readout** (both modes): whether the sender pattern matched
  ("no filter" / "matched ✓" / "no match ✗ (rule won't apply)"); whether the body
  matched; and if matched, the extracted **Amount** (flagged if missing, since it's
  required), **Type**, **Title**, **Last 4**, **Date** (formatted), and **Ref** if
  present. A regex compile error surfaces inline as "Regex error: {message}".
- **Save** validates the regex compiles and a body pattern exists; toasts on
  success/failure.
- Editing an existing rule shows a destructive **"Delete rule"** button (confirm
  `Alert`).

---

## 14. Automation → Ignored Messages

**Route:** `automation/ignored`, native header "Ignored messages". *(Entry point
today: Settings → Automation.)*

**Purpose:** a rescue list for SMS the pre-filter auto-rejected as non-financial,
in case it was wrong. Shows the most recent 200.

### Layout & interactions
- **Empty state:** 🚫 "Nothing ignored" / "Messages the pre-filter skipped will appear
  here."
- **Populated:** hint text ("Tap "Force" to run one through parsing anyway."), then
  rows: sender (bold) + a 2-line body preview (muted) + a **"Force ›"** button.
- **Force** re-runs that message through parsing (which sends it into the Review
  Popup's pending queue — see §15), shows a success toast, and removes it from this
  list immediately.

---

## 15. Global Overlay: Review Popup

Not a route — see §1. Source: `src/features/review-popup/{ReviewStack,ReviewCard,useReviewQueue}`.
Every AUTO transaction passes through this before it ever reaches the ledger; there is
no silent auto-commit path in the shipped code.

### Container (ReviewStack)
- A transparent `Modal` sliding up to cover ~92% of the screen height; the remaining
  strip is a tappable backdrop that closes the popup.
- Top bar: a single centered circular chevron-down button that closes the popup.
- **Loading:** centered spinner while the pending queue is fetched.
- **Populated:** a plain decorative bar peeks out from behind the top card (only when
  at least one more card remains) to hint at stack depth, with the current
  `ReviewCard` on top of it. Only **one** peeking layer is rendered, regardless of how
  deep the real queue is.
- **Auto-close:** once the queue is empty (and no action is currently in flight), the
  popup closes itself. If at least one card was committed this session, it fires a
  summary toast — "All caught up · N added" (plus "· N new account(s)" if any bank
  accounts were auto-created), with a **"Set type"** action button that jumps straight
  to Manage → Accounts when new accounts exist.
- **Closing without finishing:** tapping the backdrop or the close button leaves every
  remaining card `PENDING` — nothing is lost, and the popup will reappear next time
  it's triggered.

### Per card (ReviewCard)
Every card is always shown in a single, fully-editable layout (see the divergence note
below — there is no separate "compact vs. expanded" state today).

- **Header:** "Pending · X of Y" counter + a thin fill-progress bar.
- **Amount:** large, directly-editable signed numeric input, colored by type, with a
  `UpiClassBadge` alongside when known.
- **Subline:** the resolved merchant/display name (re-derived live from the current
  Merchant Map, not just whatever the parser originally guessed) + formatted
  date/time; a second small line shows the raw UPI VPA if one is present.
- **Debit/Credit** `SegmentedControl`.
- **Fields:**
  - **Title** text input — editing and then blurring it **re-runs the categorization
    lookup** against current Merchant Routes using the edited text, but only adopts
    the result if an actual rule fired (so it won't clobber a category the user
    already picked by hand).
  - **Category** `FieldRow` (inline-create) · **Tags** `TagInput`.
  - **Learning block** (shown whenever there's something learnable — a usable UPI ID,
    a derivable merchant name, or an existing route being corrected):
    - A switch labeled **"Remember this merchant"** normally, or **"Update this
      rule"** when a route already matched this card and the user changed its
      pre-filled category (a "correction").
    - When on, depending on context: a read-only note of which rule it will update
      (correction case); or a scope choice — **"Just this UPI ID"** vs. **"This
      merchant"** (with an editable "words to remember" text field) — plus a note when
      the VPA looks like a shared aggregator/QR/gateway code explaining it'll save by
      merchant name instead; or, for a personal/P2P UPI ID, a **"Who is {vpa}?"**
      name field in place of the scope choice.
  - **"Exclude from totals"** toggle.
  - Collapsible **"Original SMS"** footer (sender + tap-to-reveal full body).
- **Actions (three buttons, not swipe gestures — see below):**
  - **"Later"** (ghost) — sends this card to the back of the queue (skip-for-now);
    resurfaces once every other pending card has been dealt with.
  - **"Ignore"** (secondary) — permanently marks the underlying message `IGNORED`;
    no transaction is created.
  - **"Confirm"** (primary, disabled until amount > 0) — commits: creates the
    transaction, links it back to the source message, auto-resolves-or-creates a bank
    Account when the parsed data includes last-4 digits (toasting "New account · X"),
    applies the learning decision if the switch was on, and shows a "Confirmed
    {amount}" toast with an **Undo** action (deletes the created transaction and
    returns the message to the top of the pending queue).
  - All three are mutually exclusive while one is processing (a spinner shows on
    whichever was tapped; the others are inert, not just visually disabled, to avoid a
    double-tap racing the animation).

### Divergence from `plan/features/review-popup/spec.md`
The plan doc (written across phases 2/3/5) describes a **swipe-right-to-confirm /
swipe-left-to-expand-into-edit-mode / swipe-down-to-skip** gesture model, with a
visually distinct "compact" card that only expands into "edit mode" on demand. **None
of that is implemented.** The shipped card has no swipe gestures at all — it's the
three explicit buttons above, and the card is always rendered in the single, fully
field-editable layout described above. Also not implemented: the spec's "Confirm all"
batch-approve action, its duplicate-transaction warning banner, and its "you have N
transactions from the last N days" aging header. The spec's Phase-5 "AI badge" doesn't
exist either — there is no LLM/AI integration anywhere in the current codebase.
Conversely, the **automatic bank-Account creation on confirm** and the post-clear
"Set type" shortcut into Manage → Accounts are real, shipped behavior that the plan
doc doesn't mention at all.

---

## 16. Out of Scope / Not Yet Built

Documented here only as pointers, so nothing is silently lost — none of this is
detailed above.

- **Settings tab** (`(tabs)/settings.tsx`) — excluded per request; to be covered in a
  separate pass. It is currently the sole host of two substantial flows that link out
  to screens documented above:
  - **Automation section** (Android only) — a master "Enable auto-ingestion" switch
    (with an explanatory permission-rationale `Alert` the first time it's turned on),
    SMS-permission status/grant row, a **"Need approval"** toggle (review every SMS
    transaction vs. auto-add ones that already have a name+amount+debit/credit and
    only route incomplete ones to review), links to all four Automation screens
    (§11–§14), and a **"Re-process messages"** tool (pick a date range, re-run parsing
    across saved messages in that window and re-scan the inbox for anything missed).
  - **Import CSV** (`ImportSheet`) — a multi-phase flow: choose a `.csv` file (via the
    system file picker) → parse (auto-detects this app's own export format vs. a
    generic Time/Type/Amount/Category/Notes layout) → preview (row count, detected
    date range, a list of categories that will be newly created, any unparseable rows
    with reasons, a per-profile target picker when multiple profiles exist, a "Skip
    duplicates" toggle) → import. Accounts are explicitly not imported. Requires a
    native rebuild to function (falls back to an explanatory error toast if the native
    file-picker module isn't present).
  - Presumably general app settings, CSV export, and other content not reviewed for
    this document.
- **Onboarding** — `plan/features/onboarding.md` specs a skippable 3-screen first-run
  flow (Welcome → trim/confirm starter categories → Ready, gated on an `app_meta`
  "onboarded" flag). **None of this exists in code.** The root layout has no
  onboarding route or gate of any kind. What actually happens on first launch today:
  `seedIfEmpty()` silently inserts one default "Personal" profile and 9 starter
  categories (Food, Transport, Groceries, Bills, Shopping, Health, Entertainment,
  Income, Misc — each with a preset color and icon), and the user lands directly on
  the Dashboard's empty state with no welcome flow at all.
- **Insights / charts / budgets** — referenced elsewhere as planned future work; no
  screen, route, or component for either exists in the current codebase.

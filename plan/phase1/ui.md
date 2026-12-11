# Offline Ledger MVP — Phase 1 UI/UX Spec

> Companion to `phase1/spec.md`. This document turns the screen list into a
> build-ready interface design: a small design system, a shared component
> inventory, ASCII wireframes for every screen and state, and the
> interaction/motion details that make logging a transaction feel instant.
>
> **North-star UX metric:** open app → transaction saved in **< 5 s and < 5 taps**.
>
> **This is the design foundation for the whole app.** The tokens (§1) and the
> component inventory (§2) are defined once here; the Phase 2–5 UI docs
> (`phaseN/ui.md`) inherit them and only add what's new. Surfaces introduced
> later (the Review Popup, automation settings, AI badges) extend — never
> replace — the patterns below.

---

## 1. Design Foundations (Design Tokens)

Define these once in `src/theme/` and never hardcode values in components.

### 1.1 Color (semantic, not literal)

| Token | Light | Dark | Use |
| :--- | :--- | :--- | :--- |
| `bg` | `#F7F8FA` | `#0E0F12` | app background |
| `surface` | `#FFFFFF` | `#17191D` | cards, sheets, rows |
| `surfaceAlt` | `#F0F2F5` | `#21242A` | inputs, chips (unselected) |
| `border` | `#E4E7EC` | `#2A2E35` | hairlines, dividers |
| `text` | `#16181D` | `#F2F4F7` | primary text |
| `textMuted` | `#667085` | `#98A2B3` | secondary / captions |
| `primary` | `#3B5BFE` | `#6C83FF` | actions, FAB, active tab |
| `debit` | `#E5484D` (red) | `#FF6369` | expenses / negative |
| `credit` | `#2E9D5B` (green) | `#46C97E` | income / positive |
| `warning` | `#E5A800` | `#F4C13B` | destructive confirm accents |

> **Amount color rule:** DEBIT amounts render in `debit`, CREDIT in `credit`,
> everywhere (rows, dashboard, modal preview) so sign reads pre-attentively.
> Category colors come from `categories.color` and are used **only** for the
> category dot/chip and the dashboard chart — never for amount text.

### 1.2 Typography (scale)

| Token | Size / Weight | Use |
| :--- | :--- | :--- |
| `display` | 34 / 700 | amount on the keypad |
| `h1` | 24 / 700 | screen titles, big totals |
| `h2` | 18 / 600 | section headers, card totals |
| `body` | 15 / 500 | row primary text |
| `caption` | 13 / 500 | dates, tags, muted meta |
| `mono` | 15 / 600 tabular-nums | **all amounts** (aligns decimals) |

> Use **tabular figures** for every money value so columns of numbers line up.

### 1.3 Spacing, radius, elevation, motion

- **Spacing scale (px):** 4, 8, 12, 16, 20, 24, 32. Screen gutter = 16.
- **Radius:** inputs/cards = 12, chips/pills = 999 (full), sheets = 20 (top corners), FAB = 28.
- **Elevation:** flat surfaces + 1px `border`; only the FAB and bottom sheet get a soft shadow.
- **Touch targets:** min **44×44**; keypad keys ≥ 56 tall.
- **Motion:** 150–220ms ease-out for sheets/modals; 90ms for chip selection;
  spring for the FAB. Respect "reduce motion."
- **Haptics:** light tick on keypad press, success tick on save, warning on delete.

---

## 2. Shared Component Inventory

Build these once in `src/components/`; screens compose them.

| Component | Notes |
| :--- | :--- |
| `Screen` | safe-area wrapper + standard gutter + scroll/refresh |
| `AppHeader` | title + optional left/right slots (profile, month switcher) |
| `MonthSwitcher` | `‹  June 2026  ›`, tappable center → month grid sheet |
| `SummaryCard` | label + big tabular amount + optional delta/icon |
| `CategoryBar` | one row of the breakdown: dot, name, amount, % bar |
| `TxRow` | ledger row (see §5.2) |
| `DayHeader` | sticky "Today / Yesterday / 25 Jun" group header |
| `Chip` | selectable pill (category, tag, filter) — selected/unselected states |
| `SegmentedControl` | DEBIT / CREDIT (and reused for filters) |
| `Keypad` | custom numeric pad (see §5.3) |
| `TagInput` | autocomplete multi-select with create-on-Enter |
| `BottomSheet` | reusable for pickers (category, profile, month, confirm) |
| `FAB` | floating + button, bottom-right |
| `Button` | primary / secondary / ghost / destructive |
| `EmptyState` | icon + title + subtitle + optional CTA |
| `Toast` | success / error / **undo** (for delete) |
| `Skeleton` | shimmer rows/cards for loading |

---

## 3. Navigation Map

```
Bottom Tab Bar (always visible except in modal)
├── ⬜ Dashboard   (tab 1, default)
├── ☰ Ledger       (tab 2)
└── ⚙ Settings     (tab 3)

Presented as MODAL over any tab:
└── Add / Edit Transaction   (full-height sheet, slides up)

Presented as BOTTOM SHEETS (over current screen):
├── Category picker / create
├── Profile picker
├── Month picker (grid)
└── Confirm dialogs (delete, discard, wipe)
```

Tab bar: 3 icons + labels; active = `primary`. The **FAB sits above the tab bar**
on Dashboard and Ledger (not on Settings).

---

## 4. Global Layout Rules

- Every screen = `AppHeader` (sticky) + content + (optional) `FAB`.
- Pull-to-refresh on Dashboard and Ledger.
- One primary action per screen, max. Keep chrome minimal.
- All lists handle three states: **loading (skeleton) → empty → data**, plus
  **error** (toast + retry).

---

## 5. Screen-by-Screen

### 5.1 Dashboard

**Goal:** monthly health in one glance + fastest path to "Add".

```
┌─────────────────────────────────────────┐
│  Personal ▾                  June 2026 ‹›│  ← header: profile + month switcher
├─────────────────────────────────────────┤
│  ┌───────────┐ ┌───────────┐ ┌─────────┐│
│  │ Expense   │ │ Income    │ │ Net     ││  ← SummaryCards (tabular amounts)
│  │ ₹42,300 ↓ │ │ ₹85,000 ↑ │ │ +42,700 ││
│  └───────────┘ └───────────┘ └─────────┘│
│                                          │
│  Spending by category                    │  ← section header (h2)
│  ● Food          ₹12,400  ████████░░ 29% │  ← CategoryBar rows, sorted desc
│  ● Transport     ₹ 7,800  █████░░░░░ 18% │     tap → Ledger filtered to category
│  ● Bills         ₹ 6,500  ████░░░░░░ 15% │
│  ● Shopping      ₹ 5,200  ███░░░░░░░ 12% │
│  ● Groceries     ₹ 4,900  ███░░░░░░░ 11% │
│  Show all (9) ›                          │  ← expand if > 5 categories
│                                          │
│                                   ┌────┐ │
│                                   │ +  │ │  ← FAB → Add Transaction
│                                   └────┘ │
├──────────────[ ⬜  ☰  ⚙ ]───────────────┤  ← tab bar
└─────────────────────────────────────────┘
```

Details:
- **Cards:** Expense is the visual anchor (largest, `debit` accent). Optional
  tiny "vs last month" delta if cheap to compute; skip if not.
- **Breakdown:** DEBIT-only; bar width = category total / max category total.
  Top 5 shown, "Show all" expands. Tapping a row deep-links to a filtered Ledger.
- **Empty state (no tx this month):**
  ```
  ┌─────────────────────────────┐
  │           🧾                 │
  │   No transactions yet        │
  │   Tap + to log your first    │
  │        ┌──────────┐          │
  │        │ + Add    │          │
  │        └──────────┘          │
  └─────────────────────────────┘
  ```
- **Loading:** 3 card skeletons + 5 bar skeletons.

### 5.2 Ledger (Main Feed)

**Goal:** scan, find, edit, delete fast at any data size.

```
┌─────────────────────────────────────────┐
│  Ledger                       June 2026 ‹›│
│  ┌─────────────────────────────────────┐ │
│  │ 🔍 Search notes…                    │ │  ← search field (debounced)
│  └─────────────────────────────────────┘ │
│  [ All ][ Debit ][ Credit ]   [Category▾]│  ← filter row (segmented + chip)
├─────────────────────────────────────────┤
│  TODAY                          −₹1,240  │  ← DayHeader (sticky) + day net
│  ┌─────────────────────────────────────┐ │
│  │ ● Food   Zomato · Lunch       −₹420 │ │  ← TxRow
│  │   2:14 PM                            │ │
│  ├─────────────────────────────────────┤ │
│  │ ● Transport  Uber             −₹320 │ │
│  │   10:02 AM                           │ │
│  └─────────────────────────────────────┘ │
│  YESTERDAY                      +₹83,760 │
│  ┌─────────────────────────────────────┐ │
│  │ ● Income  Salary           +₹85,000 │ │
│  │   9:00 AM                            │ │
│  └─────────────────────────────────────┘ │
│                                   ┌────┐ │
│                                   │ +  │ │  ← FAB
│                                   └────┘ │
├──────────────[ ⬜  ☰  ⚙ ]───────────────┤
└─────────────────────────────────────────┘
```

**TxRow anatomy:**
```
● [cat color]  CategoryName  ·  tag chips (scroll) / note   ⟶   ±₹amount
               HH:MM AM/PM                                       (debit/credit color)
```
- Left: category color dot + name; secondary line = time; tags as small chips
  (horizontally scrollable) or note preview if no tags.
- Right: signed, colored, tabular amount.

**Interactions:**
- **Tap** row → Edit modal (prefilled).
- **Swipe left** → reveals red Delete; full swipe deletes → **Toast with UNDO**
  (5s). Delete cascades junction rows.
- (Optional) **Swipe right** → Duplicate (opens Add modal prefilled, time = now).
- **Infinite scroll:** `onEndReached` loads next page; footer spinner.
- **Sticky day headers** with per-day net on the right.

**States:**
- Empty (no tx in month): EmptyState + Add CTA.
- No results (filters too narrow): "No matches — clear filters" ghost button.
- Loading: skeleton rows.

### 5.3 Add / Edit Transaction (Modal) — THE critical screen

**Goal:** thumb-friendly, amount-first, one screen, no scrolling for the common case.
Layout is **inverted**: preview up top, keypad pinned to the bottom (thumb zone).

```
┌─────────────────────────────────────────┐
│  ✕                Add               Save │  ← header: cancel / title / save
│                                          │
│  [  Debit  |  Credit  ]                  │  ← SegmentedControl (default Debit)
│                                          │
│                 ₹ 420                     │  ← live amount (display type, debit color)
│                 Food · 2 tags             │  ← summary line (category + tag count)
│                                          │
│  Category   ● Food ▾                      │  ← tap → category bottom sheet
│  Tags       [Zomato ✕][Lunch ✕] + add     │  ← TagInput chips + add
│  When       Today, 2:14 PM ▾              │  ← defaults now; tap → date/time
│  Profile    Personal ▾                    │  ← hidden if only one profile
│  Note       Add a note…                   │  ← single tap-expand text field
│                                          │
│ ┌─────────────────────────────────────┐ │
│ │   7      8      9                    │ │
│ │   4      5      6                    │ │  ← custom Keypad (bottom = thumb zone)
│ │   1      2      3        ⌫           │ │
│ │   .      0           [  Save  ]      │ │  ← Save also on keypad for one-thumb flow
│ └─────────────────────────────────────┘ │
└─────────────────────────────────────────┘
```

Behavior:
- **Opens with keypad up, amount focused.** No keyboard pop for amount (custom pad).
- **Type** default DEBIT; switching recolors the amount instantly.
- **Category:** tapping opens a bottom sheet of category chips + "＋ New category"
  inline (name + color → created and selected). Last-used category pre-selected.
- **Tags:** type to filter existing (case-insensitive); Enter creates new
  (`findOrCreate`); selected render as removable chips. Recent/frequent tags
  surface first.
- **When:** defaults to now; tap → native date+time picker. Most users never touch it.
- **Profile:** defaults to default profile; collapsed when single-profile.
- **Note:** collapsed single line; expands on focus (uses system keyboard, which
  temporarily covers the keypad — that's fine, note is last).
- **Save:** disabled until `amount > 0`. Two save affordances (header + keypad).
- **Save & Add Another:** long-press Save keeps the sheet open, resets amount,
  retains type/category/profile → batch entry. Single-tap Save = normal close.
- **Edit mode:** title = "Edit", a **Delete** button appears (header overflow or
  footer), fields prefilled, tag diffing on save.
- **Discard guard:** if dirty, ✕ asks "Discard changes?" via confirm sheet.

**Validation (inline, gentle):**
- Amount required & > 0 → Save disabled otherwise (no error shouting).
- Everything else optional except type + profile (always defaulted).

### 5.4 Settings

```
┌─────────────────────────────────────────┐
│  Settings                                │
├─────────────────────────────────────────┤
│  DATA OFFLOAD                             │
│  ↧ Export CSV                          ›  │  ← headline feature
│                                          │
│  MANAGE                                   │
│  ● Categories                          ›  │
│  # Tags                                ›  │
│  ◐ Profiles                            ›  │
│                                          │
│  DATA                                     │
│  Transactions            1,284           │
│  Database size           2.4 MB          │
│  Wipe all data                         ›  │  ← double-confirm, destructive red
│                                          │
│  ABOUT                                     │
│  Version                 1.0.0 (Phase 1) │
├──────────────[ ⬜  ☰  ⚙ ]───────────────┤
└─────────────────────────────────────────┘
```

**Export CSV flow:**
1. Tap → bottom sheet: pick **profile** + **month** (default = current).
2. "Export" → generate → native share sheet (`expo-sharing`).
3. Toast on success ("Exported June 2026 · 84 rows"); header-only file if empty.

**Manage sub-screens (simple list + CRUD):**
- **Categories:** list with color dot + usage count; tap to edit (name, color,
  icon); add via +; delete confirms ("X transactions become Uncategorized").
- **Tags:** list with usage count; rename; **merge** (select two → merge into one,
  re-points junction rows); delete.
- **Profiles:** list; add/rename; set default (radio); delete blocked if it has
  transactions (RESTRICT → explain in toast).

---

## 6. Cross-Screen Interaction Patterns

- **Undo-first destruction:** deletes always show a 5s UNDO toast before they're
  irreversible-feeling; the row animates out.
- **Optimistic-feel writes:** local DB is fast — close the modal immediately on
  save, refresh list in background; if the write fails, toast + reopen draft.
- **Deep links:** Dashboard category → Ledger pre-filtered; "Add Another" keeps context.
- **Sticky thumb zone:** primary actions (FAB, Save, keypad) live in the bottom
  third where the thumb rests.
- **Consistent month + profile context** shared across Dashboard ↔ Ledger via the
  store, so switching month on one reflects on the other.

---

## 7. States Matrix (don't ship without these)

| Screen | Loading | Empty | Error | Special |
| :--- | :--- | :--- | :--- | :--- |
| Dashboard | card+bar skeletons | "No transactions" + Add | toast + retry | month with 0 spend |
| Ledger | skeleton rows | "Nothing logged" + Add | toast + retry | no-results (filters) |
| Add/Edit | n/a (instant) | n/a | save-failed toast | dirty-discard confirm |
| Settings | inline counts spinner | n/a | export-failed toast | empty-month export |

---

## 8. Accessibility & Polish Checklist

- [ ] All icon-only buttons have `accessibilityLabel`
- [ ] Min 44×44 touch targets; keypad keys ≥ 56 tall
- [ ] Amount + totals use tabular figures; sufficient contrast (WCAG AA)
- [ ] Color is never the *only* signal (DEBIT/CREDIT also use − / + and labels)
- [ ] Dynamic type / font scaling doesn't break the keypad layout
- [ ] Dark mode verified on every screen
- [ ] Haptics on keypad / save / delete (respect system setting)
- [ ] Reduce-motion honored for sheet/FAB animations
- [ ] Safe-area insets respected (notch + home indicator)

---

## 9. Build Order for the UI Layer

1. **Theme tokens + core components** (`Button`, `Chip`, `Screen`, `BottomSheet`, `Toast`).
2. **Tab + modal navigation shell** with placeholder screens.
3. **Add/Edit modal** (keypad first) — it generates the data everything else shows.
4. **Ledger** (TxRow, day headers, swipe, pagination).
5. **Dashboard** (cards + category bars) once data exists.
6. **Settings + Export flow.**
7. **States + a11y + dark-mode + haptics polish pass.**

---

### Locked UI decisions
1. **Category picker:** bottom-sheet of chips — scales past 10 categories, reuses
   the shared `BottomSheet` component.
2. **Tab bar style:** labels + icons (recommended default for clarity).
3. **Save & Add Another:** long-press Save — keeps the UI clean for single-entry
   (the 90% case); power users discover it quickly.

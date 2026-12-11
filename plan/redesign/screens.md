# Screens — navigation and per-screen redesign

This doc lays out each screen top to bottom. Supporting docs:
- **Tokens and components:** `design-system.md`.
- **Motion:** `motion.md`.
- **Current-state problems:** `screenshot-review.md`.

Dark mode is the primary design target.

---

## 1. Navigation

```
Root Stack (native headers on pushed screens)
├─ (tabs)  expo-router Tabs + custom <TabBar>
│  ├─ index      Home          badge: pending count (accent pill)
│  ├─ ledger     Ledger
│  ├─ split      Split
│  └─ settings   Settings
├─ person/[id]             push
├─ transaction/[id]        modal (full screen), Save in header
├─ split/[txId]            formSheet
├─ review                  modal route, replaces the global ReviewStack overlay
├─ settings/organize       push (Categories · Tags · Accounts · Profiles)
├─ settings/automation     push (hub) → email · merchants · rules/[id] · ignored
└─ settings/data           push (Backup · Restore · Undo · Import · Export · Wipe)
```

**Changes from today:**
- Tab roots use `LargeTitle`, which replaces `AppHeader`.
- **Deleted:** `advanced.tsx`, `manage/*` (folded into `settings/organize`), the
  `manage/people` list (folded into Split), and `automation/sender-allowlist` (folded into Email).
- The split editor becomes a sheet, so it no longer stacks a second modal on top.
- The deepest path drops from 5 levels to 3.

---

## 2. Home

```
  October ▾                                   (AV)   ← LargeTitle + profile avatar (2+ profiles)

  Spent in October
  ₹12,480                                            ← hero, rolling digits, whole rupees
  ↓ 8% vs September · ₹20,000 in                     ← footnote; income in positive

  ╭─ pace chart ───────────────────────────────╮
  │      ....··········  ← September (ghost)   │
  │   __/‾‾‾‾●  ← October so far (accent line) │
  │ 1 Oct                              31 Oct  │
  ╰────────────────────────────────────────────╯

  ┌────────────────────────────────────────────┐
  │ (⇅) 72 to review                 Review  › │  ← accentSoft card, the only "attention" slot
  └────────────────────────────────────────────┘

  Spending
  ▇▇▇▇▇▇▇▅▅▅▅▅▅▃▃▃▃▃▂▂░░░░░                    ← CategoryStackBar, top 5 + Other
  (◧) Bills          ₹4,323    29%
  (⑂) Food           ₹3,556    24%
  (…) Misc           ₹3,124    21%
  Show all

  Recent                                See all
  [TxRow] [TxRow] [TxRow]
                                          (＋)   ← FAB, hides on scroll
```

- **Hero has no card.** The number sits directly on `bg`, with no gradient and no border.
  - The delta compares against the same day of last month.
  - The delta turns `caution` only when this month's pace is higher.
- **Pace chart:** cumulative spend by day for this month (accent, 2px) against last
  month (ghost, `separator` color, 1.5px dashed).
  - A dot marks today. Height 120.
  - Draws in on first view and when the month changes.
  - Tapping a day shows a tooltip with that day's total.
- **Attention slot** merges `PendingBanner` and `BatchSuggestionCard`.
  - It shows a count only, never a ₹ sum.
  - With nothing pending it shows the merchant suggestion if one exists, otherwise it is hidden.
- **Category rows** have no colored bar per row. The stack bar carries the color, and
  each row shows chip, name, amount and percent. Tapping a row opens the Ledger filtered.
- **Changing month:** swipe the hero left or right, or tap the title for the month sheet.
  The hero rolls and the chart re-draws.
- **Empty state:** Receipt duotone, "Nothing spent yet in December", **Add expense**.

## 3. Ledger

```
  Ledger                           Oct ▾   [⚲]
  ╭ 🔍  Search merchants, notes, amounts      ╮   ← sticky on scroll (ChromeSurface)
  [All] [Spent] [Received] [Food ✕] [family ✕]      ← one horizontal chip row
  Today · ₹1,240
  (🛒) Innovative Retail Co ⊘         ₹160      ← excluded: ⊘ glyph, amount at 60% opacity
       Groceries · HDFC ••4321 · family   4:58 PM
  28 Oct · ₹2,152
  (🚗) BP Highway                    ₹275
       Transport · slice ••1357       11:16 PM
  (🍴) Sharma Sweets                 ₹1,020
       Food · slice ••1357 · friends   9:41 PM
```

- The segmented control is gone. `All / Spent / Received` become the first three chips,
  and active category, account and tag filters join the same row.
- **The filter sheet** shows all facets inline: Category grid, Account list, Tag chips,
  then Apply. No more sheet-to-sheet hops.
- Day headers are sticky and neutral. The day total excludes excluded rows, and the
  header shows only the date when the total is zero.
- Merchant names use display-name normalization (title case, gateway suffixes stripped).
- TxRow v2 adds press scale, long-press action sheet, swipe left to delete, swipe right
  to split, and a first-run auto-peek.
- The list leaves bottom padding for the tab bar and FAB, and the FAB hides on scroll down.
- **Empty states:**
  - "Nothing matches" with **Clear filters**.
  - "Nothing logged in October" with **Add expense**.

## 4. Split

```
  Split                                   [＋]   ← add person

  Owed to you
  ₹7,144                                          ← hero, no card
  across 5 people

  ┌────────────────────────────────────────────┐
  │ (MA) Mama          1 open          ₹2,735 › │  ← initials avatar, amount in text color
  │ (SA) Sadiq         6 open          ₹1,752 › │
  │ (AN) Anuj         12 open          ₹1,313 › │
  │ (SD) Saad          4 open            ₹946 › │
  │ (AR) Anurag        3 open            ₹397 › │
  └────────────────────────────────────────────┘
  Settled up · 4                                ▾
```

- This screen absorbs `manage/people`: add from the header, and rename or delete from
  the Person screen.
- The footnote paragraph moves behind an ⓘ next to "Owed to you".
- **Empty state:** Users duotone, "Split an expense to see who owes you", **Open Ledger**.

## 5. Person

```
  ←  Sadiq                                   ⋮   ← Rename · Phone · Reopen all · Delete
  Owes you
  ₹1,752
  ₹1,990 split all time
  [            Settle up            ]           ← primary accent pill
  Open · 6
  (🍴) Swiggy            19 Jul · of ₹903   ₹301
  (🍴) Coffee Nook       19 Jul · of ₹332   ₹111
  ...
  Settled · 3                                  ▾
```

- The per-row check icons are removed. To settle a single line, swipe or long-press it.
- Row tap opens the transaction.
- "Reopen all" moves into the ⋮ menu.
- **Settling up** runs `SuccessCheck`, a `Confirm` haptic, and the hero rolls to ₹0.

## 6. Add / edit transaction (modal)

```
  ✕            New expense             Save     ← Save in accent; disabled = textTertiary
          [ Spent | Received ]                  ← neutral segmented (no red)
               ₹ 160                            ← hero size, text color, keypad-driven
          (🛒) Groceries ▾                       ← category chip directly under amount
  ┌──────────────────────────────────────────┐
  │ Title     Innovative Retail Co           │
  │ When      31 Oct, 4:58 PM              › │
  │ Account   HDFC ••4321                  › │
  └──────────────────────────────────────────┘
  ┌──────────────────────────────────────────┐
  │ Split with people              Not split›│  (edit only)
  └──────────────────────────────────────────┘
  More ▾   Tags · Exclude from totals · Someone's paying me back · Original SMS
  Delete transaction                              ← negative text (edit only)
  ┌───────┬───────┬───────┐
  │   1   │   2   │   3   │                       ← AmountKeypad (new mode, or tap amount)
  │   4   │   5   │   6   │
  │   7   │   8   │   9   │
  │   .   │   0   │   ⌫   │
  └───────┴───────┴───────┘
```

- **New mode:** the keypad is open and the amount is focused. Typing the amount, picking a
  category and tapping Save is a 3-tap add.
  - The keypad collapses when another field is focused.
  - "Save & add another" becomes a long-press on Save, plus an option in the toast.
- **Edit mode:** the keypad stays hidden until you tap the amount.
- The single Save button is in the header. The bottom Save and the red filled Delete are removed.
- Hint paragraphs become one-line subtitles inside "More".

## 7. Split editor (formSheet)

- Header: "Split ₹160" plus Save.
- `Equally | Exact` segmented control.
- A participant `ListGroup` with an initials avatar, name, and a tabular amount field.
- "+ Add people" opens the person picker sheet (kept; restyled with avatars and checkmarks).
- Remainder: one neutral line, "₹20 unassigned · Give it to me". Use `caution` only when
  over-allocated.
- "I paid for them entirely" and "Remove split" are plain and destructive text rows.

## 8. Review (route)

```
  ✕   Review                     3 of 72        ← thin accent progress bar under header
                     ╭──────────────────────╮
                     │  ₹264                │   ← SwipeCardStack, opaque card
                     │  Zomato              │
                     │  13 Nov · 10:25 PM   │
                     │  HDFC ••4321         │
                     │                      │
                     │  (🍴) Food  ▾        │   ← suggested category, tap to change
                     │  Remember Zomato ○   │
                     │  Edit details ›      │
                     ╰──────────────────────╯
  [ Ignore ]        [ Later ]        [ Add ]     ← Add = accent; buttons mirror swipes
  ─────────────────────────────────────────────
  Zomato · 9 more pending          Add all as Food ›   ← merchant batch shortcut
```

- **Swipe right to add, left for later.** Ignore is a button only. Thresholds trigger
  haptics, and the card follows the finger with velocity.
- **Batch row:** when other pending items share this merchant, one tap adds them all
  with the chosen category, then shows "9 added · Undo".
- **List mode** (toggle in the header): a compact list of all pending items with
  multi-select, then Add or Ignore. This handles the backlog of 72.
- "Edit details" expands the card into the full form: type, tags, exclude, rule scope
  (`RuleScopePicker`) and original SMS.
- **Finished:** `SuccessCheck` and "All clear. 72 reviewed." The second and last
  celebration in the app.

## 9. Settings

```
  Settings
  Automation
    Auto-add from SMS & email                 [●]
    Ask before adding                         [●]
    Status          SMS allowed · Email off   ›    → settings/automation
  Organize
    Categories · Tags · Accounts · Profiles   ›    → settings/organize
  Data
    Backup, restore, import & export          ›    → settings/data
  About
    Version 1.2.0 · 302 transactions · 5.3 MB
```

- Status is text only. A single `caution` icon appears only when something needs fixing,
  replacing the green "Granted ✓".
- **settings/organize:** a segmented header (Categories · Tags · Accounts · Profiles),
  using the same list and sheet editor pattern for all four.
  - The category editor gains an icon picker and the curated palette.
  - Account row tap opens the editor.
  - Profile default is shown once with a checkmark.
- **settings/automation:**
  - Sources: SMS, and Email (inline form plus senders).
  - Behaviour.
  - Learning: Merchant map, promoted.
  - Troubleshoot: Ignored, Parsing rules, Re-process.
  - The parsing rule editor gets its own route, which fixes the double header.
  - Merchant map drops the internal "Seed" filter.
- **settings/data:** Backup · Restore · Undo last restore · Import CSV · Export CSV ·
  Wipe all data (destructive text, last).

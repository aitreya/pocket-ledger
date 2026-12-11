# Rollout: phases, tasks, risks

**Constraints**
- Android only.
- Dark mode is checked first, light mode second.
- Each phase can ship on its own and leaves the app working.
- Work on a dedicated branch (`redesign`), not `split-transactions`, which has uncommitted work.

**Docs:** read the v56 docs for every API before coding (see `AGENTS.md`).

**New dependencies, installed together in Phase 0 so only one dev rebuild is needed:**
- `npx expo install react-native-svg @expo-google-fonts/geist`
- `npm i phosphor-react-native`
- Remove `expo-glass-effect`. Also drop `expo-linear-gradient` once `Screen` and `MonthSummary` no longer use it.

---

## Phase 0: Foundation (the biggest visible change for the least work)

1. **Fix the font bug (B1).**
   - Delete the `applyGlobalFont` monkey-patch.
   - Add `AppText` / `AppTextInput` with `variant` props that map to Geist families.
   - Codemod the `Text`/`TextInput` imports.
   - Add an ESLint `no-restricted-imports` rule for `Text` from `react-native` in `src/app` and `src/features`.
2. **`src/theme/tokens.ts`** gets the v2 palette (dark first), the type scale, spacing, radius and the one shadow.
   - Delete `gradients` and the old accents.
   - Keep temporary aliases (`debit→text`, `credit→positive`, `pending→accent`, …) so screens still compile. Remove them at the end of Phase 3.
3. **`src/theme/motion.ts`**: spring and tween tokens.
4. **`src/lib/haptics.ts`**: an Android haptic map using `performAndroidHapticsAsync`.
5. **`src/lib/merchantName.ts`**: the display-name normalizer.
   - Title case, strip gateway suffixes, keep known acronyms, prefer `displayName`.
   - Unit tests against real samples (`ZOMATO CYBS`, `INNOVATIVE RETAIL CO`, `SHARMA SWEETS CASH COUNTER`, `BP HIGHWAY`).
6. **`src/lib/money.ts`**: whole-rupee hero, paise only when non-zero, Indian grouping.
   - Verify `Intl` under Hermes.
7. **Categories.**
   - Add the curated palette and `nearestPaletteKey()`.
   - Add an Ionicons → Phosphor name map.
   - Write a DB migration (color hex → key, icon → Phosphor name) with a migration test.
   - Update the seeds.
8. **New primitives:**
   - `AppIcon`, `Amount`, `RollingNumber`, `PressScale`, `TextField`, `Switch`, `ListGroup`, `LargeTitle`, `ChromeSurface`, `Disclosure`, `EmptyState` (restyled).
9. **Restyle in place:**
   - `Screen` (no gradient), `Card`, `Button`, `Chip`, `Badge`, `CategoryIcon`, `TxRow`, `DayHeader`, `Toast`, `ListRow`, `SegmentedControl`.
10. **Delete and merge:**
    - Delete `SourceMark`, `UpiClassBadge`, `Skeleton`.
    - Merge `SettingsRow`, `SettingsToggleRow` and `FieldRow` into `ListRow`.

**Exit criteria:**
- Geist renders everywhere.
- No red expense amounts, title-cased merchants, no paise noise, working switches.
- `npx tsc --noEmit` and `npm test` pass.

> **Status (2026-12-11): code done on branch `redesign`, not yet checked on a device.**
> `tsc`, all 776 jest tests and an Android bundle export pass. Needs one new dev
> build (`react-native-svg` added; `expo-glass-effect` and `expo-linear-gradient`
> removed). Carried into later phases: Skeleton → fade-in (Phases 2–3, with the
> screen rewrites), UpiClassBadge removal (Phase 3, Review), and moving screens
> onto `TextField`, `ListGroup` and `Disclosure` (Phases 3–4).

## Phase 1: Chrome and motion base

1. Custom `TabBar` (spring indicator, fill icons, accent count badge) on expo-router `Tabs`. Delete `AppHeader`.
2. FAB: hide on scroll, safe bottom insets on every list (fixes B2), and remove the 96px padding hacks and the Toast `+72` guess.
3. Rewrite `BottomSheet` on gesture-handler + Reanimated with the same props: drag, velocity dismiss, detents, keyboard.
4. Add `OptionSheet`, which replaces the Account, Profile and Tag pickers. Restyle `CategoryPickerSheet` as a grid with an icon picker.
5. Apply `PressScale` and haptics to every tappable.

> **Status (2026-12-11): code done on branch `redesign`, not yet checked on a device.**
> No rebuild needed (no new native packages). Done: custom `TabBar` (sliding
> accent pill, fill icons, accent badge; `AppHeader` → `LargeTitle`); FAB
> hides on scroll on Home and Ledger, with `FAB_CLEARANCE` replacing the 96px
> paddings and the Toast offset tied to `TAB_BAR_HEIGHT`; `BottomSheet`
> rewritten on gesture-handler + Reanimated (spring open, drag the header to
> dismiss, flick to dismiss, same props); `OptionSheet` now backs the Account,
> Profile and Tag pickers; `CategoryPickerSheet` is a 4-column grid with an
> inline "New" form, and a shared `CategoryEditorFields` (colour + icon
> picker) is used there and on the Categories screen. `PressScale` accepts
> function styles and now covers field rows, month switcher/picker, person
> picker, settle sheet, and the Split and Person screens.
> Not done: sheet detents (not needed yet); remaining small header icon
> buttons keep plain `Pressable` until their screens are rewritten (Phases 3–4).
> Also retuned the category palette (more colourful icons; see
> design-system.md §1.3).

## Phase 2: Home and Ledger

1. Home:
   - `HeroStat` with `RollingNumber`.
   - `PaceChart` (svg, needs a new DAO query for daily cumulative spend in this month and last).
   - The attention slot.
   - `CategoryStackBar` and ranked rows.
   - Month swipe.
2. Ledger:
   - Sticky search, the chip row, and the inline filter sheet.
   - Neutral day headers.
   - TxRow long-press sheet, swipe actions and the first-run peek.
   - `LinearTransition` on insert and delete.

> **Status (2026-12-11): done on branch `redesign` and checked on the Pixel**
> (`node scripts/screenshots.mjs "phase 2"`, all 17 shots). Home: `PaceChart`
> (cumulative spend vs last month, draws in, drag or tap to read a day; the
> ghost line hides when last month is empty), "vs last month" delta in the
> hero, attention slot (pending first, else merchant suggestion), 
> `CategoryStackBar` (top 5 + Other) with icon rows, swipe the hero to change
> month, fade-in instead of skeletons. New `getDailySpend` DAO and tested
> `src/lib/pace.ts`. Ledger: one chip row (All / Spent / Received + active
> filters), `LedgerFilterSheet` with every facet inline, restyled search,
> long-press `ActionSheet` (Edit, Split, Map merchant, Exclude/Count, Delete,
> with Undo on exclude), fade-in instead of skeleton.
> Not done: `LinearTransition` on row insert/delete and the first-run swipe
> peek (moved to Phase 5 polish; layout animations on a long SectionList need
> the performance pass first).

## Phase 3: Transaction, Split, Person, Review

1. Transaction modal: `AmountKeypad`, a single header Save, the category chip under the amount, and a "More" disclosure.
2. Split tab with initials avatars and an add-person header action. Fold `manage/people` into it.
3. Person screen: ⋮ menu, swipe to settle a line, and `SuccessCheck` on settle-up.
4. Split editor as a `formSheet`.
5. Review as a route:
   - `SwipeCardStack`.
   - Merchant batch "Add all as …".
   - List mode with multi-select.
   - `SuccessCheck` on clear.
6. Remove the token aliases.

> **Status: done** (tsc, 781 tests, `node scripts/screenshots.mjs "phase 3"`).
> Transaction: `AmountKeypad` open by default when adding, tap the amount to
> reopen it; one Save pill (long-press Save = save and add another; the
> "Added" toast offers "Add another"); Spent/Received with no red or green;
> category chip; grouped Title / When / Account / Split rows; "More" holds
> tags, exclude, payback and the original SMS; Delete as red text.
> Split: initials `Avatar`, add-person header button (`PersonEditorSheet`),
> hero with no card and an ⓘ for the footnote; `manage/people` removed.
> Person: ⋮ menu (rename/phone, reopen all, delete), swipe right on a line to
> settle or reopen, long-press menu, `SuccessCheck` when the balance hits ₹0.
> Owed-money heroes show paise (₹108.50), unlike spend totals.
> Split editor: header "Split ₹160" + Save, Equally | Exact, avatar rows, a
> neutral "₹20 unassigned · Give it to me" line (caution only when over).
> Kept as the slide-up modal route rather than a `formSheet`: Android form
> sheets with text inputs and the keyboard are unreliable in
> react-native-screens, and the modal already behaves like a sheet.
> Review: now the `/review` route (was a `Modal`, which hid toasts and Undo).
> Swipe the card right to add, left for later; Ignore is a button. Thin
> progress bar, "Add all N from X as Category" for same-payee messages (one
> Undo for the batch), list mode with select-all, `SuccessCheck` "All clear.
> N reviewed." Token and typography aliases are gone from `tokens.ts`.
> Not verified on device: the review screen, because the test phone had no
> pending messages during the screenshot pass. `UpiClassBadge` is still used
> by the Merchant map screens and goes in Phase 4.

## Phase 4: Settings IA

1. `settings/index` (4 groups), then `organize`, `automation` (hub, merchants, rules route, email with inline senders) and `data`.
2. Delete `advanced.tsx`, `manage/*`, `automation/sender-allowlist.tsx`, `AutomationSection` and `AutomationAdvancedSection`.
3. Fix every `router.push` call site. Typed routes flag the misses at compile time.

**Status: done.** Checked on device.
- Settings has four groups. Automation keeps the two switches on the hub; everything else is under
  `settings/automation` ("Sources & rules"). Organize rows open `settings/organize` on the matching tab.
  Data opens `settings/data`. About shows version, transaction count and database size.
- `advanced.tsx`, `manage/*`, `AutomationSection`, `AutomationAdvancedSection`, `SettingsSection`/`SettingsRow`
  and `UpiClassBadge` are deleted. The manage screens live on as panes in `src/features/organize/`.
- Organize lists are grouped rows. An account row opens its editor (which holds "View transactions");
  the profile default shows once as a value and is changed from the editor.
- Merchant map: pill search, no Seed tab, no class badges, grouped rows, "0 uses" hidden.
- Changed from the plan: the sender allowlist stays its own screen ("Senders"), linked from
  Troubleshoot and from Email. It holds SMS senders as well as email ones, so folding it into the
  email screen would hide the SMS half. The parsing rule editor keeps its current route.

## Phase 5: Polish

- Copy pass (`motion.md` §4) and empty states everywhere.
- Reduce Motion support, font scale 1.3×, 360dp screens, gesture vs 3-button navigation.
- A light-mode pass.
- Update `plan/phase1/ui.md` (point it here) and `plan/screens-and-functionality.md`.

**Status: checks done** on device; the phone's settings were restored after each one.
- Font 130%: nothing breaks. List row titles may now wrap to two lines, and category
  picker labels shrink to fit instead of cutting off.
- 360dp width (density 480): no problems.
- Animations removed (`animator_duration_scale 0`): every sheet and screen opens and
  closes; Reanimated's default `ReduceMotion.System` handles it.
- Light mode: full pass, nothing unreadable.
- 3-button navigation: skipped on request.
- Copy: em dashes and the emoji in the Home merchant suggestion are gone; the
  suggestion card is restyled; deleting from the edit screen names the amount and
  merchant ("Delete ₹142.30 at Innovative Retail Co?", Delete / Keep).
- The edit screen shows bank titles the way the Ledger does ("Innovative Retail Co",
  not "INNOVATIVE RETAIL CO").
- Not done yet: row add/delete animations and the first-run swipe hint (wait for the
  performance pass), and the old plan docs update.

---

## Performance pass (after Phase 1, before Phase 2)

Reported after Phase 0: some taps feel slightly laggy. Measure before
changing anything:

1. Check it on a **release build** (`npx expo run:android --variant release`).
   Debug builds run unoptimised JS and are always slower.
2. Profile the slow taps with React DevTools Profiler / Perfetto to see
   whether the cost is JS (re-renders) or native (screen transition).
3. Suspects to rule in or out:
   - Every row is a `PressScale` (one Reanimated shared value + animated
     style each); rows with `pressedStyle` also re-render on press-in.
   - `RollingNumber` mounts a 0–9 strip per digit on Home.
   - Screen transitions: JS stack vs native stack animation settings.
   - Ledger list: `FlatList`/`SectionList` tuning (`getItemLayout`,
     `windowSize`), or moving to FlashList.
   - The `Text` wrapper reads a context on every Text (cheap, but verify).

## Risks

| Risk | Mitigation |
|---|---|
| Tabular figures misbehave with Geist on the device | Test a column of `1,11,111` / `88,888` first. Fallback is Geist Mono for amounts |
| Phosphor bundle size / cold start | Named imports through `AppIcon`; measure before and after |
| `Intl.NumberFormat('en-IN')` missing in Hermes | Keep the custom formatter |
| Hermes v1 memory issue with Reanimated (fixed in SDK 57) | Keep animations to what's in `motion.md`; watch memory |
| Category migration changes the colors users chose | Nearest-hue mapping keeps the "family" |
| Merchant normalizer mangles names | Display-only; raw text stays in the DB; tests on real samples; Merchant Map `displayName` wins |
| Haptic constants feel different across devices | Tune on the owner's phone; helper is no-op safe |

## Verification for each phase

- `npx tsc --noEmit` and `npm test`.
- Run on the Android device in **dark mode**, and re-take the same 11 screenshots in `screenshots/` for before/after comparison.
- Light-mode spot check.

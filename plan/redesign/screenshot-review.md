# Screenshot review: current app, dark mode, real data

This reviews 11 screenshots in `screenshots/`, taken 2026-12-11.

**The owner uses dark mode almost exclusively, so dark is the primary theme.**
Every screen is designed and reviewed in dark mode first. Light mode stays
supported and gets a final check.

Findings are ordered by visual impact.

## 1. Bugs found

### B1. The custom font never loads, so the app renders in Roboto
- **Evidence:** every screenshot shows Roboto glyphs (the `R`, `₹` and digits), not Plus Jakarta Sans.
- **Cause:** `applyGlobalFont()` (`src/theme/fonts.ts:62`) patches `Text.render`.
  - In RN 0.85, `Text` is no longer an object with a `render` function.
  - So `typeof original !== "function"` and the patch returns **silently**.
- **Fix (Phase 0):**
  - Delete the monkey-patch.
  - Add an `AppText` / `AppTextInput` component that maps `variant` → Geist family.
  - Migrate the `Text` imports (codemod plus a lint rule banning `Text` from `react-native` in `src/app` and `src/features`).
- **Note:** this alone will change the app's feel noticeably. Roboto is a big part of why it reads as "default Android".

### B2. The FAB covers row amounts
- **Evidence:** in the Ledger, the FAB sits on top of "RAVI MEHTA −₹…" and hides the amount. The same happens on Home over "INNOVATIVE RETAIL…".
- **Fix:** the FAB hides on scroll-down (see `motion.md`), and lists get a bottom inset equal to the FAB height plus 16.

### B3. Switches are broken-looking in dark mode
- **Off state:** the track is nearly invisible against the surface (Add screen "Exclude from totals", Review "Remember this merchant").
- **On state:** a dark thumb sits on a violet track, which looks wrong (Settings).
- **Fix:** a custom `Switch`.
  - Off: `surfaceHigh` track with a `separator`-colored outline and a `textSecondary` thumb.
  - On: `accent` track with an `onAccent` thumb.
  - The thumb springs between positions, with a `Toggle_On`/`Toggle_Off` haptic.

## 2. Biggest visual problems (what actually makes it look "not extraordinary")

1. **ALL-CAPS merchant names.**
   - "INNOVATIVE RETAIL CO", "SHARMA SWEETS CASH COU…", "ZOMATO CYBS" and "MS GREEN BOWL" shout on every row, and long ones truncate.
   - This is the single loudest thing in the Ledger, Home, Person and Review screens.
   - **Fix:** a display-name normalizer, applied only at render time and in new titles. Raw text stays in the DB.
     - Title-case the name: "Innovative Retail Co", "Ms Green Bowl".
     - Strip gateway suffixes such as `CYBS`, `PVT LTD`, `LIMITED`, `INDIA`, `PAYU`, `RAZORPAY`, and trailing IDs: "Zomato", "Swiggy".
     - Keep known acronyms (BP, HDFC, IRCTC).
     - Prefer the Merchant Map `displayName` when one exists.
2. **Paise everywhere.** "₹12,480.50", "₹3,910.40", "₹217.00" and "+₹0.00" double the digit count.
   - **Fix:** the hero shows whole rupees. Rows show paise only when they are non-zero, and smaller and muted. A day total of ₹0 is hidden.
3. **Red/green on every amount.**
   - The Ledger is a column of red.
   - Day headers show a green "+₹0.00" for days with only excluded items.
   - Split and Person amounts are all green.
   - Debit is red in the segmented control and the amount input.
   - **Fix:** apply the money rules in `design-system.md` §1.2.
4. **"Excluded" pills.** 3 of the 8 visible Ledger rows carry an outlined pill, which is noisy.
   - **Fix:** use a 16px ⊘ glyph after the title, and show the amount in `textTertiary` with a strikethrough-free 60% opacity. That tells the user "doesn't count" without a word.
5. **The tab badge "72" is a big red bubble.** It's the loudest pixel on every screen.
   - **Fix:** an `accent` count pill, capped at "9+". Red is reserved for errors.
6. **The pending banner shows "72 transactions pending · ₹5,40,210.75".** A ₹6.8L sum of unreviewed SMS is alarming and meaningless, since it mixes debits and credits.
   - **Fix:** "72 to review" with no sum. See §3 for the backlog itself.
7. **A blue-tinted gradient hero card on near-black.** The two dark tones fight, and the hero looks like a different app.
   - **Fix:** a flat hero with no card at all. The number sits directly on `bg`, which is how Copilot and Revolut do it.
8. **Every row in every list has a filled, colored category tile.** It works, but with the saturated Material colors (bright orange fork-knife, magenta bills) the list looks busy.
   - **Fix:** use the muted curated palette with 20px glyphs.
9. **Generic outline person icons** on Split and People.
   - **Fix:** initials avatars ("SA", "AN") on `surfaceHigh`.
10. **Destructive and primary buttons are huge filled blocks.**
    - The Edit screen has a full-width filled Save and a full-width filled red Delete.
    - The Add screen has a disabled Save that renders as muddy indigo with unreadable text.
    - **Fix:** a single Save in the header. Delete becomes a `negative` text row at the bottom. The disabled state is `surfaceHigh` with `textTertiary`.
11. **Stacked bordered cards.** The Add/Edit form, the Review form and the Settings groups each have a 1px border plus a fill.
    - **Fix:** in dark mode, use tone only (`surface` on `bg`). Hairlines appear only between rows.
12. **The settle check icon repeats on every Person row in accent.** Six accent circles compete with the Settle up button.
    - **Fix:** remove them. Settle a single line with a swipe or long-press.
13. **UPPERCASE section labels** with wide tracking ("SPENDING", "RECENT", "OPEN · 6", "MANAGE").
    - **Fix:** sentence case `caption` in `textSecondary`.

## 3. Product insight from the data

- **72 pending reviews.** The review queue is clearly the main friction point.
  One-card-at-a-time with a full form is too slow for that backlog. The redesign adds:
  - **Swipe card stack** for speed: right = add, left = later (see `motion.md`).
  - **Group by merchant:** "Swiggy · 9 pending → Add all as Food". This one action can clear most of the queue.
  - **Bulk actions** in a list mode: select several → Add / Ignore.
  - The card shows only amount, name, date and suggested category. Everything else goes behind "Edit".
- **Many excluded transactions** (transfers, family payments). Excluded rows should
  recede visually (see item 4) rather than shout.
- **Tags like "family" and "friends" are used.** Tags are worth keeping on the row's meta line, but only as text.

## 4. What already works (keep)

- Large left-aligned titles on tab roots ("Ledger", "Split", "Settings").
- Day-grouped Ledger with sticky day headers.
- The structure of the Split → Person → Settle flow.
- Settings grouped into labelled sections with one-line subtitles under the rows.
- The Category picker as a sheet with icon chips.
- The Split editor's "Equally / Exact amounts" model and the people picker.

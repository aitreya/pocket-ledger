# Design system v2 — final decisions

This replaces "Ink & Cobalt" (`src/theme/tokens.ts`). Everything here is a
decision, not a proposal. Contrast ratios are computed with WCAG 2 math.
Android only. Motion and haptics are in `motion.md`.

---

## 1. Color — "Ink + Iris"

**Concept.** Near-monochrome UI. The greys are **tinted very slightly toward
the accent hue** (OKLCH hue ≈285, chroma ≤0.01). Pure grey looks dead next to
a colored accent, and tinted neutrals are what make Linear, Radix and Copilot
feel "expensive".

One accent, **Iris** (blue-violet), is used only for things you can tap or
that are selected. Money is never shown as a traffic light. Why Iris:
- It is far from red and green on the hue wheel, so it never collides with
  money meaning.
- It is more distinctive than the current generic cobalt.
- It is calmer than lime or coral.
- It holds 6:1 contrast in both themes.

### 1.1 Tokens

| Role | Light | Dark | Notes |
|---|---|---|---|
| `bg` | `#F5F5F7` | `#0D0D11` | Dark is a tinted near-black, never `#000` |
| `surface` | `#FFFFFF` | `#16161B` | Cards, list groups |
| `surfaceHigh` | `#FFFFFF` + `floating` shadow | `#202027` | Chrome: tab bar, sheets, toast. Light mode lifts by shadow, dark by lightness |
| `separator` | `#E3E3E9` | `#2B2B33` | Hairlines only |
| `text` | `#15151B` | `#ECECF2` | 16.7:1 / 16.5:1 on bg |
| `textSecondary` | `#5B5B67` | `#A2A2B0` | 6.2:1 / 7.7:1 |
| `textTertiary` | `#6E6E7A` | `#8C8C96` | ≥4.6:1 / ≥4.9:1 on every surface; timestamps, placeholders |
| `accent` | `#5F49D1` | `#B0A6FF` | 5.7:1 / 8.7:1 on bg |
| `onAccent` | `#FFFFFF` | `#15103A` | 6.3:1 / 8.0:1 |
| `accentSoft` | `#EFEDFA` | `#312F44` | Selected chips and rows, attention card, tab indicator |
| `positive` | `#25755A` | `#5CBF94` | **Income amounts and "settled" checks only** |
| `negative` | `#C23B30` | `#FF8077` | **Destructive actions and errors only**, never expense amounts |
| `caution` | `#955F00` | `#E3AE45` | Text and icon only (permission missing, over-allocated, pace above last month) |
| `scrim` | `rgba(13,13,17,0.40)` | `rgba(0,0,0,0.60)` | Behind sheets |

**Removed:** `debit`, `credit`, `pending`, `auto`, `clsGovt`, `surfaceRaised`,
`surfaceAlt`, `warning`, and the whole `gradients` object.

### 1.2 Money color rules

| Kind | Rendering |
|---|---|
| Expense | `text` color, no sign: `₹482` |
| Income | `positive` with a plus sign: `+₹85,000` |
| Owed to you / you owe | `text` color plus a label ("owes you"); never color alone |
| Deltas | "↓ 8% vs Nov" in `textSecondary`; `caution` only when this month's pace is above last month's |

### 1.3 Category palette (user data)

The palette has 10 hues. Tones are generated in OKLCH at one lightness and
chroma per role, so no category looks louder than another:

- Dark: glyph L 0.80 C 0.14, chip L 0.31 C 0.06.
- Light: glyph L 0.52 C 0.13, chip L 0.945 C 0.035.
- Chroma is reduced only where a hue falls outside sRGB.

Glyph-on-chip contrast is at least 6.8:1 in dark mode and 4.4:1 in light
mode. (Retuned after Phase 0: the first version used near-grey chips, about
C 0.02, which looked faded on device.)

No palette can keep 10 categories apart by color alone for colorblind users.
So a category is always shown as **glyph + label + color**, and charts show
the top 5 categories plus "Other".

| Key | Stored hex | Light glyph | Light chip | Dark glyph | Dark chip |
|---|---|---|---|---|---|
| rose | `#A95D6A` | `#A54358` | `#FEE6E9` | `#FE9EAD` | `#4A222A` |
| terracotta | `#B16D49` | `#A34D16` | `#FEE8DC` | `#FFA475` | `#482613` |
| ochre | `#825F0F` | `#876203` | `#F9EBD3` | `#EAB443` | `#3F2D04` |
| olive | `#6D8139` | `#5D7301` | `#E9F1D7` | `#AFCC5F` | `#2B350F` |
| fern | `#277750` | `#067D4D` | `#DAF4E4` | `#62D99B` | `#0F3924` |
| teal | `#00898B` | `#037879` | `#D3F5F4` | `#04D8DA` | `#013839` |
| sky | `#0F6F95` | `#07729A` | `#D9F1FE` | `#60CBFE` | `#043549` |
| indigo | `#647EBC` | `#4564B3` | `#E5EDFE` | `#A0BDFF` | `#222F4F` |
| violet | `#8268A8` | `#7754A7` | `#F0E8FF` | `#CCABFE` | `#36284A` |
| orchid | `#8B4E78` | `#984781` | `#FEE4F4` | `#F999DA` | `#44233A` |

- The DB stores the entry's **stored hex**, which never changes. Display
  tones are resolved at render time (`resolveCategoryColor`), so they can be
  retuned without a migration.
- Old hexes (Material presets, custom colours) resolve to the nearest entry
  by OKLab distance at render time; there is no DB migration.
- These colors are used **only** in category chips and chart segments.

### 1.4 Gradients

None in the UI. Gradients on cards and buttons are the strongest "template
app" signal. They are allowed only on the app icon and splash screen.

---

## 2. Typography — Geist

**Typeface: Geist** (`@expo-google-fonts/geist`, OFL).
- We verified it contains the ₹ glyph and real tabular figures.
- Inter is the safe "default fintech" face. Geist is just as legible, with a
  more geometric, premium character, which gives the app an identity.
- Fallback for amounts only, if tabular figures misbehave on the device:
  `Geist Mono`.

**Weights:** 400, 500, 600 and 700, as four static families. The existing
`fontWeight → family` mapping in `fonts.ts` stays and is repointed to Geist.

| Token | Size / line | Weight | Tracking | Use |
|---|---|---|---|---|
| `hero` | 44 / 48 | 700 | −1.2 | The one hero number per screen |
| `title` | 28 / 34 | 600 | −0.6 | `LargeTitle` on tab roots |
| `headline` | 17 / 22 | 600 | −0.2 | Row titles, sheet titles, section headings |
| `body` | 15 / 21 | 400 | 0 | Body text, inputs |
| `bodyStrong` | 15 / 21 | 500 | 0 | Row amounts (tabular), emphasized text |
| `footnote` | 13 / 18 | 400 | 0 | Row meta line, helper text |
| `caption` | 12 / 16 | 500 | +0.2 | Section labels (sentence case), badges |

That is 7 sizes, down from 15. Set `includeFontPadding: false` on all text.

### 2.1 `<Amount>`

```
₹1,24,500.00  →   ₹  1,24,500  .00
                  ↑ 58% size, textSecondary, raised to cap height
                                ↑ 58% size, textSecondary
```

- Tabular figures everywhere except the hero.
- Indian digit grouping.
- Whole-rupee amounts drop `.00`.
- The hero uses rolling digits (see `motion.md`).
- Left-align hero numbers. RN issue #54823 adds trailing space when
  letterSpacing is set, so centered numbers drift.

---

## 3. Icons — Phosphor

Use **`phosphor-react-native`** with **`react-native-svg`**.
- Phosphor has 6 weights and strong coverage for finance and categories.
- It reads as less "stock Android" than Material Symbols.
- It replaces all Ionicons and every emoji glyph.

| Context | Size | Weight |
|---|---|---|
| Tab bar | 24 | `regular`; `fill` when selected |
| Row / category chip glyph | 20 | `regular` |
| Inline (meta, buttons) | 16 | `regular` |
| Empty state | 56 inside a 96 circle | `duotone` |

- Wrap Phosphor in `AppIcon`. Import named icons only, and watch bundle size.
- Ship a curated set of about 40 category glyphs: ForkKnife, Coffee,
  ShoppingBag, Car, Train, AirplaneTilt, House, Lightning, Drop, WifiHigh,
  DeviceMobile, FirstAid, GraduationCap, FilmSlate, GameController, Gift,
  PawPrint, Barbell, TShirt, Receipt, Bank, CreditCard, QrCode (UPI), Wallet,
  Coins, ChartLineUp, Briefcase, Users, Wrench, GasPump, Taxi, ShoppingCart,
  Pill, Scissors, Bed, Ticket, HandCoins, DotsThree, and others.
- A migration maps old Ionicons names to Phosphor names.

---

## 4. Space, shape, layers

- **Spacing (4-pt):** `4, 8, 12, 16, 20, 24, 32, 40`.
  - Screen gutter 20, section gap 28.
  - Row min-height 60, tap targets ≥48.
- **Radius:**
  - `sm 8`: badges, keypad keys
  - `md 12`: inputs, 40px chips
  - `lg 20`: cards, list groups
  - `xl 28`: sheet tops
  - `full`: chips, FAB, avatars
  - Nested radii stay concentric.
- **Layers:**
  - Content is `bg` plus `surface` groups. No borders in light mode; hairline
    borders in dark mode.
  - Chrome (tab bar, sheets, toast, FAB) is `surfaceHigh`, drawn by
    `ChromeSurface`.
- **One shadow token**, `floating`: y 4, blur 16, `rgba(13,13,17,0.08)`,
  elevation 3. Use it only on chrome in light mode. Content never gets a shadow.

---

## 5. Components

### New

| Component | Purpose |
|---|---|
| `AppIcon` | Phosphor wrapper |
| `Amount` / `RollingNumber` | Money rendering; per-digit spring roll in about 60 lines of Reanimated, no dependency |
| `HeroStat` | Label, hero amount, delta pill, sub-row. Unifies MonthSummary, the Split hero, the Person hero and the split total |
| `PaceChart` | Cumulative daily spend line against last month's "ghost" line (react-native-svg) |
| `CategoryStackBar` | Stacked horizontal bar of the top 5 + Other; draws in |
| `TextField` | The missing shared input (replaces about 12 hand-styled inputs) |
| `AmountKeypad` | Custom numeric keypad for the amount, so the system keyboard doesn't jump in |
| `ListGroup` | Inset grouped container |
| `LargeTitle` | 28/600 title on tab roots, with a trailing action slot |
| `TabBar` | Custom tab bar for expo-router `Tabs` (§5.1) |
| `ChromeSurface` | Chrome-layer surface |
| `PressScale` | Shared press feedback: scale plus haptic |
| `Disclosure` | "More details" collapsible |
| `OptionSheet` | Generic picker; replaces the Account, Profile and Tag pickers |
| `RuleScopePicker` | Shared merchant-learning block |
| `SwipeCardStack` | Review card stack with gesture physics |
| `SuccessCheck` | Check-draw plus pop. Used only for "review cleared" and "split settled" |

### 5.1 Tab bar

Use a **custom `tabBar` on expo-router `Tabs`**, not NativeTabs. NativeTabs on
Android can't do the Phosphor regular→fill swap or the spring indicator, and
it is still `unstable-` in SDK 56.

- Background `surface` with a hairline top border (calmer than `surfaceHigh` on device); height about 72 plus the inset.
- Always show icon and label. Material 3 research found that hiding labels
  hurts usability.
- The selected tab has an `accentSoft` pill (64×32) that springs between tabs.
- The selected icon switches to `fill` in `accent`.
- A count badge on Home shows pending items.

### Existing components

| Component | Action |
|---|---|
| `Screen` | Drop the gradient; flat `bg`; edge-to-edge insets |
| `AppHeader` | **Delete** → `LargeTitle` |
| `Card` | No shadow, no light-mode border, `lg` radius, one variant |
| `Button` | `primary` accent pill 52 tall · `secondary` `accentSoft` + accent label · `plain` accent text · `destructive` `negative` text. All use `PressScale` |
| `FAB` | 60px accent circle; spring press; sits above the tab bar; hides on scroll down |
| `Chip` | Unselected: `surface` + hairline. Selected: `accentSoft` + accent text. Drop `dotColor` |
| `SegmentedControl` | Keep custom: `surfaceHigh` track with a spring-sliding thumb. Neutral; drop `activeColor` |
| `Badge` | 2 tones: neutral and accent |
| `UpiClassBadge`, `SourceMark` | **Delete** |
| `CategoryIcon` | 40px chip, resolved from the palette key |
| `CategoryBar` | **Replace** → `CategoryStackBar` + ranked rows |
| `DayHeader` | Sticky; "Today" / "Yesterday" / "Thu, 11 Dec"; day total in `textSecondary` |
| `ListRow` | Absorbs `SettingsRow`, `SettingsToggleRow` and `FieldRow`; those three are **deleted** along with `SettingsSection` |
| `MonthSummary` | **Replace** → `HeroStat` + `PaceChart` |
| `MonthSwitcher` | Title button "December ▾" plus a horizontal swipe on the hero |
| `BottomSheet` | **Rewrite** on gesture-handler + Reanimated with the same props, so all 16 consumers migrate for free. Adds drag, velocity dismiss, detents, rubber-band and keyboard awareness |
| `CategoryPickerSheet` | Search plus a 4-column chip grid; create inline with palette and icon picker |
| `Account/Profile/TagPickerSheet` | Merge → `OptionSheet` |
| `Toast` | `ChromeSurface` pill; springs up; swipe to dismiss; sits above the tab bar |
| `EmptyState` | Duotone icon in a 96px `accentSoft` circle, a headline, one line of text, one button |
| `Skeleton` | Delete. Data is local, so use fade-in instead |

### 5.2 TxRow v2

```
[chip]  Swiggy                         ₹482
        Food · HDFC ••21           8:42 PM
```

- 40px chip. Title in `headline`. Meta line in `footnote`.
- Amount is tabular. Income is shown as `+₹` in `positive`.
- At most one 16px status glyph (split / payback / excluded), in `textTertiary`.
- Long-press opens an action sheet: Edit · Split · Map merchant · Exclude · Delete.
- Swipe left to delete, right to split. The action icon takes its color at the
  threshold, with a haptic.
- The first time the Ledger is opened, the first row auto-peeks 24px to teach
  the swipe, instead of showing a hint paragraph.

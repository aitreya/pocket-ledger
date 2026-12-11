# Motion, haptics & voice

Research consensus: the gap between "functional" and "extraordinary" is rarely
*more* animation. It is:
1. Every touch responds within one frame.
2. Motion is springy and can be interrupted.
3. Haptics land at the same instant as the visual change.
4. There are a few signature moments, and everything else stays quiet.

Implementation: Reanimated 4.3 + gesture-handler 2.31 (both installed). There are
no animation libraries to add: no Moti, Lottie or Skia.

All values live in `src/theme/motion.ts`.

---

## 1. Tokens

| Token | Config | Use |
|---|---|---|
| `snappy` | spring `{damping 20, stiffness 400, mass 0.6}` | Press-in, toggles, tab indicator, segmented thumb |
| `bouncy` | spring `{damping 14, stiffness 300, mass 0.8}` | Press release, FAB, success pop, card snap-in |
| `smooth` | spring `{damping 26, stiffness 260, mass 1}` | Sheets, layout shifts, list insert/remove, toast |
| `gentle` | spring `{damping 22, stiffness 180, mass 1}` | Number roll, chart draw-in, hero changes |
| `fadeIn` | 200 ms ease-out | Content appearing |
| `fadeOut` | 140 ms ease-in | Content leaving (exits ≈ 30% faster) |
| `micro` | 120 ms ease-out | Color/background changes (never springs) |

Rules:
- Springs for anything that moves. Tweens for opacity and color, which never bounce.
- Gesture releases pass their **velocity** into the spring.
- Nothing blocks input. Every animation can be interrupted mid-flight.
- Routine motion never runs longer than 300 ms.
- **Reduce Motion** (`AccessibilityInfo.isReduceMotionEnabled` / Reanimated
  `ReduceMotion.System`) → springs become 0 ms jumps, rolls become crossfades.

## 2. Interaction map

| Where | What happens |
|---|---|
| Every tappable (rows, buttons, chips, cards) | `PressScale`: 0.97 on press-in (`snappy`), back with `bouncy`. Large cards: 0.985. Rows also tint to `surfaceHigh` |
| Home hero amount | **Rolling digits** (`gentle`, 25 ms stagger per digit, right-to-left). Plays on first mount (from 0), on month change and after add/edit. Static ₹ and commas |
| Month change (swipe hero / pick month) | Hero rolls; pace chart and category bar re-draw; list crossfades (`fadeIn`). The direction of the 8px slide matches the month direction |
| Pace chart | Line strokes in left→right over ~600 ms (`gentle`) on first view and data change only; the "today" dot pops (`bouncy`) at the end |
| Category stack bar | Segments grow from the left, 30 ms stagger |
| List first render | First 8 rows fade + rise 8px, 30 ms stagger. Only the first screenful, only on first mount of the tab |
| Row insert / delete | `LinearTransition` (`smooth`); delete = fade + height collapse 200 ms |
| Tab switch | Indicator pill springs (`snappy`); icon regular→fill; content crossfade 150 ms. No full-screen slide |
| FAB | Hides (translateY + scale 0.8) on scroll down; returns on scroll up (`bouncy`) |
| Bottom sheets | Open with `smooth`; follow the finger; dismiss if velocity > 800 px/s down or dragged > 40%; rubber-band above the top detent; scrim fades with progress |
| Segmented control | Thumb slides (`snappy`) |
| Toast | Slides up from the tab bar (`smooth`), swipe down to dismiss, auto-hide after 3 s |
| Review card stack | Card follows the finger 1:1 and rotates up to 8° with x. Commits at 35% width or 600 px/s; flies out carrying velocity. The next card scales 0.94→1 and rises 8px (`bouncy`). Below the threshold it snaps back (`smooth`). Label fades in under the finger past the threshold: "Add" (accent) / "Later" (neutral) |
| Settle up / review cleared | `SuccessCheck`: circle + check stroke draws in 300 ms, pop 1→1.08→1, `Confirm` haptic; owed amount rolls to ₹0. **These are the only two celebration moments in the app** |
| Amount keypad | Key press scale 0.94; the typed digit slides in from below (`snappy`); backspace slides out |
| Empty states | Fade in. No looping float (it drains battery) |

## 3. Haptic map (Android)

Use `Haptics.performAndroidHapticsAsync(AndroidHaptics.X)`. It runs on the
device's haptic engine, needs no VIBRATE permission, and Expo recommends it over
`impactAsync`/`notificationAsync`, which are simulated with the vibrator and feel
buzzy.

Wrap it in `src/lib/haptics.ts` as no-op-safe helpers.

| Moment | Haptic |
|---|---|
| Toggle on / off | `Toggle_On` / `Toggle_Off` |
| Chip, segment, month, picker item select | `Segment_Tick` |
| Swipe crosses threshold (row actions, review card) | `Context_Click` (again if the swipe crosses back) |
| Save, confirm card, settle up, review cleared | `Confirm` |
| Delete confirmed, validation error, swipe rejected | `Reject` |
| Long-press menu | `Long_Press` |
| Sheet snaps to a detent | `Gesture_End` |
| Keypad keys | `Keyboard_Tap` |
| Tab taps, scrolling, routine navigation | **none** |

Test on the real device: motors vary, and `Segment_Frequent_Tick` may do nothing.

## 4. Voice (microcopy)

Short, calm, human. A money app earns trust by being quiet, so there's no
mascot, no streaks and no nagging.

| Instead of | Write |
|---|---|
| "You're all caught up! 🎉" | "All clear. 12 added." |
| "No transactions found for the selected filters" | "Nothing matches. Clear filters" |
| "Swipe right on a transaction in Ledger to split it" (hint paragraph) | (the row auto-peeks) + empty state "Split an expense to see it here" |
| "SPENT THIS MONTH" | "Spent in December" |
| "Are you sure you want to delete this transaction?" | "Delete ₹482 at Swiggy?" with buttons **Delete** / **Keep** |

Rules:
- Sentence case everywhere.
- Use Indian grouping (`₹1,24,500`).
- No emoji in UI chrome.
- Name the specific thing in confirmations.

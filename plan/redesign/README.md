# Redesign — "Quiet Ledger"

A full visual, motion and information-architecture redesign. The goal: move
the app from "functional and fine" to something that looks and feels premium.

**Scope**
- Android only. iOS is not built or used.
- Dark mode is the primary theme. Light mode stays supported.

This folder supersedes the visual parts of `plan/phase1/ui.md`. The
behaviour and spec docs elsewhere in `plan/` still apply.

| Doc | What it covers |
|---|---|
| `README.md` | Direction, decisions at a glance, research summary |
| `screenshot-review.md` | What's wrong today, from real screenshots, including 3 bugs |
| `design-system.md` | Final color, type, icon, spacing and component decisions |
| `motion.md` | Springs, interaction map, haptic map, microcopy voice |
| `screens.md` | Navigation and every screen, top to bottom |
| `rollout.md` | Phased build order, file-level tasks, risks, verification |

---

## 1. Decisions at a glance

| Area | Decision | Why |
|---|---|---|
| Color | **Ink + Iris**: near-black tinted greys plus one blue-violet accent (`#B0A6FF` dark / `#5F49D1` light) | Monochrome plus one accent is the premium-app consensus. Tinted greys look "expensive". Iris never clashes with money red/green |
| Money | Expense in text color, income `+` in muted green, red only for delete/errors | Today the ledger is a wall of red |
| Categories | 10 curated muted hues, used only in icon chips and charts | Replaces 12 saturated Material colors |
| Font | **Geist** (₹ and tabular figures verified), 4 weights, 7 sizes | Distinctive but sober. Today's custom font isn't even loading (Roboto shows) |
| Icons | **Phosphor**, regular, plus fill when selected | Replaces Ionicons and emoji; less "stock Android" |
| Depth | Flat tonal layers. No gradients, no shadows on content | Gradients and shadows are the main "template app" tells |
| Signature moments | Rolling hero number · pace chart vs last month · swipe card review · springy sheets | Research: feel comes from a few signature moments plus consistent motion, not more animation |
| Haptics | Android haptic engine, mapped per action (toggle, threshold, confirm, reject) | Today haptics only exist in pickers |
| Tab bar | Custom bar with a spring-sliding indicator and a filled selected icon | NativeTabs can't do either on Android |
| Review flow | Swipe cards + "add all from this merchant" + list mode | 72 pending items show the current flow is too slow |
| Merchant names | Title-case and strip gateway junk at display time | ALL-CAPS SMS names are the loudest thing on screen |
| IA | Settings → 4 groups; Advanced, Manage and People screens folded away | Removes sprawl and duplicate screens |
| New dependencies | `react-native-svg`, `phosphor-react-native`, `@expo-google-fonts/geist` | **One dev rebuild** (for svg). Everything else is already installed |

## 2. Research summary

Four research passes were run (Dec 2026):
- Liquid Glass, Material 3 Expressive and Expo SDK 56 tooling.
- Color science.
- Typography and icons.
- Motion and haptics, plus a teardown of praised apps: CRED, Monzo, Copilot,
  Revolut, Zerodha Kite, Nothing, Linear, Things and Airbnb.

**What separates "fine" from "extraordinary", ranked by impact per unit of effort:**
1. A small type scale (6–7 sizes) and 2–4 weights. This is the clearest sign of a system.
2. One color per meaning, everything else neutral. Color then actually *means* something.
3. No gradients or per-card shadows. Use flat tonal surfaces.
4. One big, medium-weight hero number per screen, with a delta ("↓ 8% vs Sep").
5. Numbers that animate (count-up or digit roll). This is the single strongest "alive" signal.
6. One spring language across press, sheet and list motion, and every animation can be interrupted.
7. Haptics that land at the same instant as the visual change and match its meaning.
8. Affordances instead of instruction paragraphs.
9. A consistent, non-stock icon family.
10. Progressive disclosure: summary, then chart, then detail.
11. A dark mode tuned by hand: tinted near-black, about 90% white text, elevation by lightness.
12. Designed empty, success and loading states.
13. A calm, short, human voice. No mascot, streaks or nagging (Monzo, Zerodha).
14. Perceived speed: optimistic updates and no spinners.
15. Delight used as seasoning, for real moments only: settling a split, clearing the review.

**Glass / Liquid Glass:** Apple's own guidance puts glass on floating controls
only, never on content. Android has no native equivalent, and blur is costly
there. We keep the *principle* (content opaque, chrome floats on its own
layer) and implement it with tonal surfaces.

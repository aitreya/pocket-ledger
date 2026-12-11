import { Easing, type WithSpringConfig, type WithTimingConfig } from "react-native-reanimated";

/**
 * Motion tokens (plan/redesign/motion.md §1).
 * - Springs for anything that moves.
 * - Tweens for opacity and color (these never bounce).
 * Reanimated's default `ReduceMotion.System` already honours the OS setting.
 */
export const springs = {
  /** Press-in, toggles, tab indicator, segmented thumb. */
  snappy: { damping: 20, stiffness: 400, mass: 0.6 } satisfies WithSpringConfig,
  /** Press release, FAB, success pop, card snap-in. */
  bouncy: { damping: 14, stiffness: 300, mass: 0.8 } satisfies WithSpringConfig,
  /** Sheets, layout shifts, list insert/remove, toast. */
  smooth: { damping: 26, stiffness: 260, mass: 1 } satisfies WithSpringConfig,
  /** Number roll, chart draw-in, hero changes. */
  gentle: { damping: 22, stiffness: 180, mass: 1 } satisfies WithSpringConfig,
} as const;

export const timings = {
  fadeIn: { duration: 200, easing: Easing.out(Easing.cubic) } satisfies WithTimingConfig,
  fadeOut: { duration: 140, easing: Easing.in(Easing.cubic) } satisfies WithTimingConfig,
  micro: { duration: 120, easing: Easing.out(Easing.quad) } satisfies WithTimingConfig,
} as const;

/** Press-scale targets. */
export const pressScale = {
  default: 0.97,
  large: 0.985,
  key: 0.94,
} as const;

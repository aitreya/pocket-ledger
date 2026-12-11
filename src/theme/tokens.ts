import type { TextStyle, ViewStyle } from "react-native";

/**
 * "Ink + Iris" — near-monochrome UI. Greys are tinted very slightly toward the
 * accent hue (OKLCH h≈285), and one blue-violet accent marks what you can tap or
 * what is selected. Spec: plan/redesign/design-system.md §1.
 *
 * Money rules: expense amounts use `text` (never red); income uses `positive`
 * with a "+"; `negative` is for destructive actions and errors only.
 *
 * Never hardcode hex in components. Read these via `useTheme()`. Category
 * colors come from `@/lib/categoryPalette`.
 */
export interface ColorPalette {
  bg: string;
  surface: string;
  /** Chrome layer: tab bar, sheets, toast, inputs/tracks. */
  surfaceHigh: string;
  separator: string;
  text: string;
  textSecondary: string;
  textTertiary: string;
  accent: string;
  onAccent: string;
  accentSoft: string;
  /** Income amounts and "settled" checks only. */
  positive: string;
  /** Destructive actions and errors only. Never expense amounts. */
  negative: string;
  /** Text and icon only: permission missing, over-allocated, pace above last month. */
  caution: string;
  scrim: string;
}

/** Dark is the primary theme. */
export const darkColors: ColorPalette = {
  bg: "#0D0D11",
  surface: "#16161B",
  surfaceHigh: "#202027",
  separator: "#2B2B33",
  text: "#ECECF2",
  textSecondary: "#A2A2B0",
  textTertiary: "#8C8C96",
  accent: "#B0A6FF",
  onAccent: "#15103A",
  accentSoft: "#312F44",
  positive: "#5CBF94",
  negative: "#FF8077",
  caution: "#E3AE45",
  scrim: "rgba(0,0,0,0.60)",
};

export const lightColors: ColorPalette = {
  bg: "#F5F5F7",
  surface: "#FFFFFF",
  surfaceHigh: "#EEEEF3",
  separator: "#E3E3E9",
  text: "#15151B",
  textSecondary: "#5B5B67",
  textTertiary: "#6E6E7A",
  accent: "#5F49D1",
  onAccent: "#FFFFFF",
  accentSoft: "#EFEDFA",
  positive: "#25755A",
  negative: "#C23B30",
  caution: "#955F00",
  scrim: "rgba(13,13,17,0.40)",
};

/** 4-pt spacing scale. Screen gutter = `gutter` (20). */
export const spacing = {
  xxs: 2,
  xs: 4,
  sm: 8,
  s12: 12,
  md: 16,
  lg: 20,
  gutter: 20,
  xl: 24,
  section: 28,
  xxl: 32,
  xxxl: 40,
} as const;

export const radius = {
  sm: 8,
  md: 12,
  input: 12,
  /** Cards and list groups. */
  card: 20,
  lg: 20,
  xl: 28,
  sheet: 28,
  fab: 30,
  pill: 999,
  full: 999,
} as const;

/**
 * Content never has shadows. Depth is tonal. `floating` is the only shadow and
 * is reserved for chrome (FAB, toast, tab bar) in light mode. `card`/`hero`
 * are kept as empty legacy aliases.
 */
export const shadows = {
  card: {} as ViewStyle,
  hero: {} as ViewStyle,
  floating: {
    elevation: 3,
    shadowColor: "#0D0D11",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
  } as ViewStyle,
} as const;

const TABULAR: TextStyle = { fontVariant: ["tabular-nums"] };

/**
 * Type scale (Geist). Seven sizes in total. Spec: design-system.md §2.
 * Sentence case everywhere: no uppercase labels.
 */
export const typography = {
  /** The one hero number per screen. */
  hero: { fontSize: 44, lineHeight: 48, fontWeight: "700", letterSpacing: -1.2 } as TextStyle,
  title: { fontSize: 28, lineHeight: 34, fontWeight: "600", letterSpacing: -0.6 } as TextStyle,
  headline: { fontSize: 17, lineHeight: 22, fontWeight: "600", letterSpacing: -0.2 } as TextStyle,
  body: { fontSize: 15, lineHeight: 21, fontWeight: "400" } as TextStyle,
  bodyStrong: { fontSize: 15, lineHeight: 21, fontWeight: "500" } as TextStyle,
  footnote: { fontSize: 13, lineHeight: 18, fontWeight: "400" } as TextStyle,
  caption: { fontSize: 12, lineHeight: 16, fontWeight: "500", letterSpacing: 0.2 } as TextStyle,
} as const;

/** Tabular figures for money in lists/columns. */
export const tabularNums = TABULAR;

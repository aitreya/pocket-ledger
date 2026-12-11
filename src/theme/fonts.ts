import type { TextStyle } from "react-native";

/**
 * App typeface: Geist (OFL; ₹ glyph and tabular figures verified).
 *
 * React Native on Android can't pick a weight-specific file from one family plus
 * `fontWeight`, so each static weight is registered under its own family name.
 * `@/components/Text` maps `fontWeight` → family at render time, so existing
 * `fontWeight: "600"` styles keep working.
 *
 * Historical note: this used to monkey-patch `Text.render`. That silently
 * stopped working once RN's `Text` became a plain function component, which is
 * why the app was rendering in Roboto. Always import `Text`/`TextInput` from
 * `@/components/Text`, never from `react-native`.
 */

export const FONT_FAMILY = {
  regular: "Geist-Regular",
  medium: "Geist-Medium",
  semibold: "Geist-SemiBold",
  bold: "Geist-Bold",
} as const;

/** Map for expo-font's `useFonts`. Keys are the family names above. */
export const FONT_ASSETS: Record<string, number> = {
  [FONT_FAMILY.regular]: require("@expo-google-fonts/geist/400Regular/Geist_400Regular.ttf"),
  [FONT_FAMILY.medium]: require("@expo-google-fonts/geist/500Medium/Geist_500Medium.ttf"),
  [FONT_FAMILY.semibold]: require("@expo-google-fonts/geist/600SemiBold/Geist_600SemiBold.ttf"),
  [FONT_FAMILY.bold]: require("@expo-google-fonts/geist/700Bold/Geist_700Bold.ttf"),
};

/** Resolves an RN fontWeight (string, number, "bold", "normal" or undefined) to a family. */
export function familyForWeight(weight: TextStyle["fontWeight"]): string {
  const n =
    weight === "bold"
      ? 700
      : weight == null || weight === "normal"
        ? 400
        : typeof weight === "number"
          ? weight
          : parseInt(weight, 10) || 400;
  if (n >= 700) return FONT_FAMILY.bold;
  if (n >= 600) return FONT_FAMILY.semibold;
  if (n >= 500) return FONT_FAMILY.medium;
  return FONT_FAMILY.regular;
}

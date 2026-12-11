import { useColorScheme } from "react-native";
import {
  darkColors,
  lightColors,
  radius,
  shadows,
  spacing,
  tabularNums,
  typography,
  type ColorPalette,
} from "./tokens";

export interface Theme {
  dark: boolean;
  colors: ColorPalette;
  spacing: typeof spacing;
  radius: typeof radius;
  typography: typeof typography;
}

/** Resolves the active theme from the system color scheme. Dark is the primary design. */
export function useTheme(): Theme {
  const scheme = useColorScheme();
  const dark = scheme !== "light";
  return {
    dark,
    colors: dark ? darkColors : lightColors,
    spacing,
    radius,
    typography,
  };
}

export { spacing, radius, typography, tabularNums, shadows };
export type { ColorPalette };

import type { ReactNode } from "react";
import { View, type StyleProp, type ViewProps, type ViewStyle } from "react-native";
import { shadows, useTheme } from "@/theme";

interface ChromeSurfaceProps extends ViewProps {
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Corner radius. Default 28 (sheet); use 999 for pills. */
  radius?: number;
}

/**
 * The chrome layer (design-system.md §4): tab bar, sheets, toast, menus.
 * One place to change how "floating" UI looks. Dark mode uses a lighter
 * tone; light mode adds the single soft `floating` shadow.
 */
export function ChromeSurface({ children, style, radius = 28, ...rest }: ChromeSurfaceProps) {
  const { colors, dark } = useTheme();
  return (
    <View
      {...rest}
      style={[
        { backgroundColor: colors.surfaceHigh, borderRadius: radius },
        !dark && shadows.floating,
        style,
      ]}
    >
      {children}
    </View>
  );
}

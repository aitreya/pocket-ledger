import type { ReactNode } from "react";
import { View, type ViewStyle } from "react-native";
import { spacing, useTheme } from "@/theme";

interface CardProps {
  children: ReactNode;
  /** @deprecated ignored; there is one card style. */
  variant?: "flat" | "raised";
  /** Inner padding. Use "none" for children that manage their own (e.g. a group of rows). */
  padding?: number | "none";
  style?: ViewStyle;
}

/**
 * Content container: a `surface` on `bg`, separated by tone only. It has no
 * shadow, no border in light mode, and a hairline border in dark mode.
 */
export function Card({ children, padding = spacing.md, style }: CardProps) {
  const { colors, radius, dark } = useTheme();
  return (
    <View
      style={[
        {
          backgroundColor: colors.surface,
          borderRadius: radius.card,
          borderWidth: dark ? 1 : 0,
          borderColor: colors.separator,
          padding: padding === "none" ? 0 : padding,
          overflow: padding === "none" ? "hidden" : "visible",
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

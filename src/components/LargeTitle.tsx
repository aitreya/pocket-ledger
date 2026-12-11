import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { Text } from "@/components/Text";
import { typography, useTheme } from "@/theme";

interface LargeTitleProps {
  title?: string;
  /** Replaces the title on the left (e.g. a month or profile switcher). */
  left?: ReactNode;
  right?: ReactNode;
}

/**
 * In-content large title for tab roots (M3 "large top app bar" style,
 * design-system.md §5). It sits on `bg` with no divider.
 */
export function LargeTitle({ title, left, right }: LargeTitleProps) {
  const { colors } = useTheme();
  return (
    <View style={styles.header}>
      <View style={styles.left}>
        {left ??
          (title ? (
            <Text style={[typography.title, { color: colors.text }]} accessibilityRole="header">
              {title}
            </Text>
          ) : null)}
      </View>
      {right ? <View style={styles.right}>{right}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    minHeight: 56,
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 8,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  left: { flexShrink: 1 },
  right: { flexShrink: 0, flexDirection: "row", alignItems: "center", gap: 8 },
});

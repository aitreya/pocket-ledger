import type { ReactNode } from "react";
import { StyleSheet, type ViewStyle } from "react-native";
import { SafeAreaView, type Edge } from "react-native-safe-area-context";
import { useTheme } from "@/theme";

interface ScreenProps {
  children: ReactNode;
  /** Safe-area edges to inset. Defaults to top only (the tab bar handles bottom). */
  edges?: Edge[];
  style?: ViewStyle;
}

/** Flat `bg` wrapper every screen sits inside. No gradients (design-system.md §1.4). */
export function Screen({ children, edges = ["top"], style }: ScreenProps) {
  const { colors } = useTheme();
  return (
    <SafeAreaView edges={edges} style={[styles.root, { backgroundColor: colors.bg }, style]}>
      {children}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
});

import { StyleSheet, View } from "react-native";
import { resolveCategoryColor } from "@/lib/categoryPalette";
import { getPhosphorIcon, resolveCategoryIcon } from "@/lib/categoryIcons";
import { useTheme } from "@/theme";

interface CategoryIconProps {
  color?: string | null;
  icon?: string | null;
  size?: number;
}

/**
 * Category chip (design-system.md §1.3). A muted palette tint with the glyph
 * in the hue's color. Legacy colors and Ionicons names resolve at render time.
 */
export function CategoryIcon({ color, icon, size = 40 }: CategoryIconProps) {
  const { dark } = useTheme();
  const c = resolveCategoryColor(color, dark);
  const Glyph = getPhosphorIcon(resolveCategoryIcon(icon));
  return (
    <View
      style={[
        styles.wrap,
        {
          width: size,
          height: size,
          borderRadius: Math.round(size * 0.3),
          backgroundColor: c.chip,
        },
      ]}
    >
      <Glyph size={Math.round(size * 0.5)} color={c.glyph} weight="regular" />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: "center", justifyContent: "center" },
});

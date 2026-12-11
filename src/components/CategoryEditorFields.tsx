import { ScrollView, StyleSheet, View } from "react-native";
import { AppIcon } from "@/components/AppIcon";
import { CategoryIcon } from "@/components/CategoryIcon";
import { PressScale } from "@/components/PressScale";
import { Text } from "@/components/Text";
import { TextField } from "@/components/TextField";
import { CATEGORY_ICONS, getPhosphorIcon } from "@/lib/categoryIcons";
import { resolveCategoryColor } from "@/lib/categoryPalette";
import { PRESET_CATEGORY_COLORS } from "@/lib/color";
import { haptics } from "@/lib/haptics";
import { useTheme } from "@/theme";

export interface CategoryDraft {
  name: string;
  /** Stored palette hex. */
  color: string;
  /** Phosphor icon name. */
  icon: string;
}

export const EMPTY_CATEGORY_DRAFT: CategoryDraft = {
  name: "",
  color: PRESET_CATEGORY_COLORS[0],
  icon: "Tag",
};

interface Props {
  value: CategoryDraft;
  onChange: (next: CategoryDraft) => void;
  autoFocus?: boolean;
}

/** Name, colour and icon for a category, with a live preview of the chip. */
export function CategoryEditorFields({ value, onChange, autoFocus }: Props) {
  const { colors, dark, typography } = useTheme();
  const tone = resolveCategoryColor(value.color, dark);

  return (
    <View style={styles.wrap}>
      <View style={styles.nameRow}>
        <CategoryIcon color={value.color} icon={value.icon} size={48} />
        <TextField
          style={styles.flex}
          value={value.name}
          onChangeText={(name) => onChange({ ...value, name })}
          placeholder="Category name"
          accessibilityLabel="Category name"
          autoFocus={autoFocus}
        />
      </View>

      <Text style={[typography.footnote, { color: colors.textSecondary }]}>Colour</Text>
      <View style={styles.swatches}>
        {PRESET_CATEGORY_COLORS.map((c) => {
          const t = resolveCategoryColor(c, dark);
          const selected = value.color === c;
          return (
            <PressScale
              key={c}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              accessibilityLabel={`Colour ${t.key}`}
              onPress={() => {
                haptics.select();
                onChange({ ...value, color: c });
              }}
              scaleTo={0.9}
              style={[
                styles.swatch,
                { backgroundColor: t.glyph },
                selected && { borderColor: colors.text, borderWidth: 2.5 },
              ]}
            >
              {selected ? <AppIcon name="Check" size={16} weight="bold" color={t.chip} /> : null}
            </PressScale>
          );
        })}
      </View>

      <Text style={[typography.footnote, { color: colors.textSecondary }]}>Icon</Text>
      <ScrollView style={styles.iconScroll} contentContainerStyle={styles.icons} nestedScrollEnabled>
        {CATEGORY_ICONS.map((ic) => {
          const Icon = getPhosphorIcon(ic.name);
          const selected = value.icon === ic.name;
          return (
            <PressScale
              key={ic.name}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              accessibilityLabel={ic.label}
              onPress={() => {
                haptics.select();
                onChange({ ...value, icon: ic.name });
              }}
              scaleTo={0.9}
              style={[
                styles.iconCell,
                { backgroundColor: selected ? tone.chip : colors.surface },
                selected && { borderColor: tone.glyph, borderWidth: 1.5 },
              ]}
            >
              <Icon
                size={22}
                color={selected ? tone.glyph : colors.textSecondary}
                weight={selected ? "fill" : "regular"}
              />
            </PressScale>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 12 },
  nameRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  flex: { flex: 1 },
  swatches: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  swatch: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderColor: "transparent",
    alignItems: "center",
    justifyContent: "center",
  },
  iconScroll: { maxHeight: 176 },
  icons: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  iconCell: {
    width: 48,
    height: 48,
    borderRadius: 14,
    borderColor: "transparent",
    alignItems: "center",
    justifyContent: "center",
  },
});

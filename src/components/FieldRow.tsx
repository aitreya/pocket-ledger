import { AppIcon } from "@/components/AppIcon";
import { PressScale } from "./PressScale";
import { StyleSheet, View } from "react-native";
import { Text } from "@/components/Text";
import { resolveCategoryColor } from "@/lib/categoryPalette";
import { useTheme } from "@/theme";

interface FieldRowProps {
  label: string;
  value: string;
  onPress: () => void;
  /** Shows a leading color dot (category). */
  leadingColor?: string | null;
  valueColor?: string;
  muted?: boolean;
}

/** Tappable labeled row used in the transaction modal (Category/When/Profile). */
export function FieldRow({
  label,
  value,
  onPress,
  leadingColor,
  valueColor,
  muted = false,
}: FieldRowProps) {
  const { colors, dark } = useTheme();
  return (
    <PressScale
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${value}`}
      onPress={onPress}
      style={({ pressed }) => [styles.row]}
    >
      <Text style={[styles.label, { color: colors.textSecondary }]}>{label}</Text>
      <View style={styles.valueWrap}>
        {leadingColor !== undefined ? (
          <View
            style={[
              styles.dot,
              { backgroundColor: resolveCategoryColor(leadingColor, dark).glyph },
            ]}
          />
        ) : null}
        <Text
          style={[
            styles.value,
            { color: muted ? colors.textSecondary : (valueColor ?? colors.text) },
          ]}
          numberOfLines={1}
        >
          {value}
        </Text>
        <AppIcon name="chevron-down" size={16} color={colors.textSecondary} />
      </View>
    </PressScale>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
    gap: 12,
  },
  label: { width: 78, fontSize: 14, fontWeight: "600" },
  valueWrap: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    gap: 8,
  },
  dot: { width: 12, height: 12, borderRadius: 6 },
  value: { flexShrink: 1, fontSize: 15, fontWeight: "500" },
});

import { StyleSheet, View } from "react-native";
import { CategoryIcon } from "@/components/CategoryIcon";
import { PressScale } from "@/components/PressScale";
import { Text } from "@/components/Text";
import { formatAmount } from "@/lib/money";
import { tabularNums, useTheme } from "@/theme";

interface CategoryBarProps {
  name: string;
  color?: string | null;
  icon?: string | null;
  amount: number;
  /** Share of total spend, 0..1 (shown as %). */
  share: number;
  onPress?: () => void;
}

/** One ranked category on Home: chip, name, share and amount. The stack bar above carries the colour. */
export function CategoryBar({ name, color, icon, amount, share, onPress }: CategoryBarProps) {
  const { colors, typography } = useTheme();
  const pct = Math.round(share * 100);
  return (
    <PressScale
      accessibilityRole="button"
      accessibilityLabel={`${name}, ${formatAmount(amount, "never")}, ${pct} percent`}
      onPress={onPress}
      scaleTo={0.985}
      style={styles.row}
      pressedStyle={{ backgroundColor: colors.surface }}
    >
      <CategoryIcon color={color} icon={icon} size={36} />
      <Text style={[typography.bodyStrong, styles.name, { color: colors.text }]} numberOfLines={1}>
        {name}
      </Text>
      <Text style={[typography.footnote, tabularNums, styles.pct, { color: colors.textTertiary }]}>
        {pct}%
      </Text>
      <View style={styles.amountWrap}>
        <Text style={[typography.bodyStrong, tabularNums, { color: colors.text }]}>
          {formatAmount(amount, "never")}
        </Text>
      </View>
    </PressScale>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 8,
    paddingHorizontal: 8,
    marginHorizontal: -8,
    borderRadius: 14,
  },
  name: { flex: 1 },
  pct: { minWidth: 34, textAlign: "right" },
  amountWrap: { minWidth: 76, alignItems: "flex-end" },
});

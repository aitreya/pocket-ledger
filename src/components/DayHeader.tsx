import { StyleSheet, View } from "react-native";
import { Text } from "@/components/Text";
import { typography, useTheme } from "@/theme";
import { Amount } from "./Amount";

interface DayHeaderProps {
  label: string;
  /** Net for the day (credits − debits), excluding excluded/payback rows. */
  net: number;
}

/**
 * Sticky ledger group header: "Today · ₹1,240" (design-system.md §5).
 * - A spending day shows its total in secondary text, never red.
 * - A net-income day shows "+₹…" in `positive`.
 * - A zero day shows only the date.
 */
export function DayHeader({ label, net }: DayHeaderProps) {
  const { colors } = useTheme();
  const rounded = Math.round(net);
  return (
    <View style={[styles.row, { backgroundColor: colors.bg }]}>
      <Text style={[typography.caption, { color: colors.textSecondary }]}>{label}</Text>
      {rounded !== 0 ? (
        <Amount
          value={rounded}
          variant="inline"
          paise="never"
          income={rounded > 0}
          color={rounded > 0 ? undefined : colors.textSecondary}
          textStyle={typography.caption}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 8,
  },
});

import { AppIcon } from "@/components/AppIcon";
import { PressScale } from "./PressScale";
import { StyleSheet, View } from "react-native";
import { Text } from "@/components/Text";
import { monthLabel } from "@/lib/date";
import { useTheme } from "@/theme";

interface MonthSwitcherProps {
  date: Date;
  onPrev: () => void;
  onNext: () => void;
  onPressLabel?: () => void;
}

/** ‹ June 2026 › — steps months; center tap opens the month grid. */
export function MonthSwitcher({
  date,
  onPrev,
  onNext,
  onPressLabel,
}: MonthSwitcherProps) {
  const { colors } = useTheme();
  return (
    <View style={styles.row}>
      <PressScale
        accessibilityRole="button"
        accessibilityLabel="Previous month"
        hitSlop={8}
        onPress={onPrev}
        style={styles.arrow}
      >
        <AppIcon name="chevron-back" size={20} color={colors.textSecondary} />
      </PressScale>
      <PressScale
        accessibilityRole="button"
        accessibilityLabel={`Month: ${monthLabel(date)}`}
        onPress={onPressLabel}
        disabled={!onPressLabel}
      >
        <Text style={[styles.label, { color: colors.text }]}>
          {monthLabel(date)}
        </Text>
      </PressScale>
      <PressScale
        accessibilityRole="button"
        accessibilityLabel="Next month"
        hitSlop={8}
        onPress={onNext}
        style={styles.arrow}
      >
        <AppIcon name="chevron-forward" size={20} color={colors.textSecondary} />
      </PressScale>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 4 },
  arrow: { padding: 4 },
  label: { fontSize: 16, fontWeight: "600", minWidth: 110, textAlign: "center" },
});

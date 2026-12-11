import { AppIcon } from "@/components/AppIcon";
import { PressScale } from "./PressScale";
import { format } from "date-fns";
import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { Text } from "@/components/Text";
import { haptics } from "@/lib/haptics";
import { useTheme } from "@/theme";
import { BottomSheet } from "./BottomSheet";

interface MonthPickerSheetProps {
  visible: boolean;
  onClose: () => void;
  selected: Date;
  onSelect: (d: Date) => void;
}

export function MonthPickerSheet({
  visible,
  onClose,
  selected,
  onSelect,
}: MonthPickerSheetProps) {
  const { colors, radius } = useTheme();
  const [year, setYear] = useState(selected.getFullYear());

  useEffect(() => {
    if (visible) setYear(selected.getFullYear());
  }, [visible, selected]);

  const selYear = selected.getFullYear();
  const selMonth = selected.getMonth();

  const choose = (monthIndex: number) => {
    haptics.tick();
    onSelect(new Date(year, monthIndex, 1));
    onClose();
  };

  return (
    <BottomSheet visible={visible} onClose={onClose}>
      <View style={styles.yearRow}>
        <PressScale
          accessibilityLabel="Previous year"
          hitSlop={8}
          onPress={() => setYear((y) => y - 1)}
        >
          <AppIcon name="chevron-back" size={22} color={colors.textSecondary} />
        </PressScale>
        <Text style={[styles.year, { color: colors.text }]}>{year}</Text>
        <PressScale
          accessibilityLabel="Next year"
          hitSlop={8}
          onPress={() => setYear((y) => y + 1)}
        >
          <AppIcon name="chevron-forward" size={22} color={colors.textSecondary} />
        </PressScale>
      </View>
      <View style={styles.grid}>
        {Array.from({ length: 12 }, (_, i) => {
          const active = year === selYear && i === selMonth;
          return (
            <PressScale
              key={i}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => choose(i)}
              style={[
                styles.cell,
                { borderRadius: radius.input },
                active
                  ? { backgroundColor: colors.accent }
                  : { backgroundColor: colors.surfaceHigh },
              ]}
            >
              <Text
                style={[
                  styles.cellText,
                  { color: active ? colors.onAccent : colors.text },
                ]}
              >
                {format(new Date(year, i, 1), "MMM")}
              </Text>
            </PressScale>
          );
        })}
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  yearRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 8,
    marginBottom: 16,
  },
  year: { fontSize: 18, fontWeight: "700" },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  cell: {
    width: "30%",
    flexGrow: 1,
    minHeight: 52,
    alignItems: "center",
    justifyContent: "center",
  },
  cellText: { fontSize: 15, fontWeight: "600" },
});

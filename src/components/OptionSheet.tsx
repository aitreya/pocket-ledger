import type { ReactNode } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { AppIcon, type IconName } from "@/components/AppIcon";
import { PressScale } from "@/components/PressScale";
import { Text } from "@/components/Text";
import { haptics } from "@/lib/haptics";
import { useTheme } from "@/theme";
import { BottomSheet } from "./BottomSheet";

export interface Option<T extends string | null> {
  value: T;
  label: string;
  /** Second line, e.g. an account type. */
  description?: string;
  icon?: IconName;
  /** Escape hatch for a custom leading element (e.g. a CategoryIcon). */
  leading?: ReactNode;
  /** Small trailing text, e.g. "Default". */
  meta?: string;
}

interface OptionSheetProps<T extends string | null> {
  visible: boolean;
  onClose: () => void;
  title: string;
  options: Option<T>[];
  selected: T;
  onSelect: (value: T) => void;
  /** Note under the list; pass it only when the list is effectively empty. */
  emptyText?: string;
}

/**
 * Generic single-choice picker: one sheet for accounts, profiles, tags and any
 * other "pick one" list. Selecting closes the sheet with a selection haptic.
 */
export function OptionSheet<T extends string | null>({
  visible,
  onClose,
  title,
  options,
  selected,
  onSelect,
  emptyText,
}: OptionSheetProps<T>) {
  const { colors, typography } = useTheme();

  const choose = (value: T) => {
    haptics.select();
    onSelect(value);
    onClose();
  };

  return (
    <BottomSheet visible={visible} onClose={onClose} title={title}>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.list}>
        {options.map((o) => {
          const isSelected = o.value === selected;
          return (
            <PressScale
              key={o.value ?? "__none__"}
              accessibilityRole="radio"
              accessibilityState={{ selected: isSelected }}
              onPress={() => choose(o.value)}
              scaleTo={0.985}
              style={[styles.row, isSelected && { backgroundColor: colors.accentSoft }]}
              pressedStyle={isSelected ? undefined : { backgroundColor: colors.surfaceHigh }}
            >
              {o.leading ??
                (o.icon ? (
                  <AppIcon
                    name={o.icon}
                    size={22}
                    color={isSelected ? colors.accent : colors.textSecondary}
                    weight={isSelected ? "fill" : "regular"}
                  />
                ) : null)}
              <View style={styles.text}>
                <Text
                  style={[typography.body, styles.label, { color: colors.text }]}
                  numberOfLines={1}
                >
                  {o.label}
                </Text>
                {o.description ? (
                  <Text style={[typography.footnote, { color: colors.textSecondary }]}>
                    {o.description}
                  </Text>
                ) : null}
              </View>
              {o.meta ? (
                <Text style={[typography.caption, { color: colors.textTertiary }]}>{o.meta}</Text>
              ) : null}
              {isSelected ? (
                <AppIcon name="Check" size={20} color={colors.accent} weight="bold" />
              ) : null}
            </PressScale>
          );
        })}
        {emptyText ? (
          <Text style={[typography.footnote, styles.empty, { color: colors.textSecondary }]}>
            {emptyText}
          </Text>
        ) : null}
      </ScrollView>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 0 },
  list: { gap: 2, paddingBottom: 8 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    minHeight: 52,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 14,
  },
  text: { flex: 1, gap: 1 },
  label: { fontWeight: "500" },
  empty: { padding: 12 },
});

import { Pressable, StyleSheet } from "react-native";
import { AppIcon } from "@/components/AppIcon";
import { Text } from "@/components/Text";
import { haptics } from "@/lib/haptics";
import { typography, useTheme } from "@/theme";
import { PressScale } from "./PressScale";

interface ChipProps {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  /** @deprecated ignored; category color only appears in icon chips and charts. */
  dotColor?: string | null;
  /** Shows a trailing ✕; tapping it calls onRemove. */
  onRemove?: () => void;
}

/**
 * Selectable pill for filters and tags.
 * - Unselected: `surface` with a hairline border.
 * - Selected: `accentSoft` with an accent label.
 */
export function Chip({ label, selected = false, onPress, onRemove }: ChipProps) {
  const { colors } = useTheme();
  const fg = selected ? colors.accent : colors.text;
  return (
    <PressScale
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={
        onPress
          ? () => {
              haptics.select();
              onPress();
            }
          : undefined
      }
      style={[
        styles.chip,
        selected
          ? { backgroundColor: colors.accentSoft, borderColor: colors.accentSoft }
          : { backgroundColor: colors.surface, borderColor: colors.separator },
      ]}
    >
      <Text style={[typography.bodyStrong, { color: fg }]} numberOfLines={1}>
        {label}
      </Text>
      {onRemove ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Remove ${label}`}
          hitSlop={10}
          onPress={onRemove}
        >
          <AppIcon name="close" size={14} color={fg} />
        </Pressable>
      ) : null}
    </PressScale>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 7,
    paddingHorizontal: 14,
    gap: 6,
    maxWidth: 220,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
});

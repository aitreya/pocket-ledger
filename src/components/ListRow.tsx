import type { ReactNode } from "react";
import { StyleSheet, View, type ViewStyle } from "react-native";
import { AppIcon, type IconName } from "@/components/AppIcon";
import { Text } from "@/components/Text";
import { tabularNums, typography, useTheme } from "@/theme";
import { PressScale } from "./PressScale";
import { Switch } from "./Switch";

interface ListRowProps {
  icon?: IconName;
  /** @deprecated ignored; use `leading` with a CategoryIcon. */
  dotColor?: string | null;
  /** Escape hatch, e.g. a <CategoryIcon/>. Overrides `icon`. */
  leading?: ReactNode;
  title?: string;
  subtitle?: string;
  value?: string;
  /** Right-aligned tabular count (e.g. category/tag usage). */
  usageCount?: number;
  chevron?: boolean;
  switchValue?: boolean;
  onSwitchChange?: (v: boolean) => void;
  checked?: boolean;
  /** Escape hatch: overrides value/usageCount/chevron/switch/checked. */
  trailing?: ReactNode;
  /** Full content override; keeps only the outer shell. */
  children?: ReactNode;
  onPress?: () => void;
  onLongPress?: () => void;
  accessibilityLabel?: string;
  destructive?: boolean;
  disabled?: boolean;
  /**
   * true: the row is its own rounded `surface` tile.
   * false (default): bare content with an inset hairline, composed inside a
   * parent group (`<Card padding="none">`).
   */
  standalone?: boolean;
  /** Suppress the bottom hairline; set on the last row of a group. */
  last?: boolean;
  style?: ViewStyle;
}

/** The one row component (absorbs SettingsRow, SettingsToggleRow and FieldRow over time). */
export function ListRow({
  icon,
  leading,
  title,
  subtitle,
  value,
  usageCount,
  chevron,
  switchValue,
  onSwitchChange,
  checked,
  trailing,
  children,
  onPress,
  onLongPress,
  accessibilityLabel,
  destructive,
  disabled,
  standalone = false,
  last = false,
  style,
}: ListRowProps) {
  const { colors } = useTheme();
  const tint = destructive ? colors.negative : colors.text;
  const hasLeading = !!(leading || icon);

  const content = children ?? (
    <>
      {leading ??
        (icon ? (
          <AppIcon name={icon} size={22} color={destructive ? colors.negative : colors.textSecondary} />
        ) : null)}
      <View style={styles.text}>
        <Text style={[typography.body, styles.title, { color: tint }]} numberOfLines={2}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={[typography.footnote, { color: colors.textSecondary }]} numberOfLines={2}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {trailing ?? (
        <>
          {value !== undefined ? (
            <Text style={[typography.body, { color: colors.textSecondary }]} numberOfLines={1}>
              {value}
            </Text>
          ) : null}
          {usageCount !== undefined ? (
            <Text style={[typography.body, tabularNums, { color: colors.textSecondary }]}>
              {usageCount}
            </Text>
          ) : null}
          {onSwitchChange ? (
            <Switch value={!!switchValue} onValueChange={onSwitchChange} disabled={disabled} accessibilityLabel={title} />
          ) : null}
          {checked ? <AppIcon name="checkmark" size={20} color={colors.accent} weight="bold" /> : null}
          {chevron ? <AppIcon name="chevron-forward" size={16} color={colors.textTertiary} /> : null}
        </>
      )}
    </>
  );

  const shell: ViewStyle[] = [
    styles.row,
    standalone
      ? { backgroundColor: colors.surface, borderRadius: 16 }
      : null,
    disabled && !onSwitchChange ? styles.disabled : null,
    style,
  ].filter(Boolean) as ViewStyle[];

  const divider =
    !standalone && !last ? (
      <View
        style={[
          styles.divider,
          { backgroundColor: colors.separator, left: hasLeading ? 52 : 16 },
        ]}
      />
    ) : null;

  if (!onPress && !onLongPress) {
    return (
      <View style={shell}>
        {content}
        {divider}
      </View>
    );
  }
  return (
    <PressScale
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      onLongPress={onLongPress}
      disabled={disabled}
      scaleTo={0.985}
      style={shell}
      pressedStyle={{ backgroundColor: colors.surfaceHigh }}
    >
      {content}
      {divider}
    </PressScale>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    minHeight: 56,
  },
  text: { flex: 1, gap: 2 },
  title: { fontWeight: "500" },
  divider: { position: "absolute", right: 0, bottom: 0, height: StyleSheet.hairlineWidth },
  disabled: { opacity: 0.5 },
});

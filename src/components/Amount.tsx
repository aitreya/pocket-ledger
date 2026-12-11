import { StyleSheet, View, type StyleProp, type TextStyle, type ViewStyle } from "react-native";
import { Text } from "@/components/Text";
import { amountParts, type PaiseMode } from "@/lib/money";
import { tabularNums, typography, useTheme } from "@/theme";
import { RollingNumber } from "./RollingNumber";

type Variant = "hero" | "row" | "inline";

interface AmountProps {
  value: number;
  variant?: Variant;
  /**
   * Income: renders "+₹…" in `positive`. Expenses always use the text color
   * (money is not a traffic light; see design-system.md §1.2).
   */
  income?: boolean;
  /** Excluded or non-counting amounts: rendered at reduced emphasis. */
  muted?: boolean;
  /** Default: `never` for hero, `auto` elsewhere. */
  paise?: PaiseMode;
  /** Rolling-digit animation. Default: on for hero. */
  animate?: boolean;
  color?: string;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
}

/**
 * Money rendering (design-system.md §2.1).
 * - Hero: big number. "₹" and paise at about 58% size in secondary color,
 *   aligned to the top.
 * - Row/inline: tabular figures, with paise only when non-zero, shown muted.
 */
export function Amount({
  value,
  variant = "row",
  income = false,
  muted = false,
  paise,
  animate,
  color,
  style,
  textStyle,
}: AmountProps) {
  const { colors } = useTheme();
  const parts = amountParts(value, paise ?? (variant === "hero" ? "never" : "auto"));
  const main = color ?? (muted ? colors.textTertiary : income ? colors.positive : colors.text);
  const sub = color ?? (income && !muted ? colors.positive : colors.textSecondary);
  const sign = income ? "+" : "";

  if (variant === "hero") {
    const base = typography.hero;
    const small: TextStyle = {
      fontSize: Math.round((base.fontSize ?? 44) * 0.58),
      lineHeight: Math.round((base.fontSize ?? 44) * 0.58 * 1.1),
      fontWeight: "600",
      color: sub,
      marginTop: Math.round((base.fontSize ?? 44) * 0.1),
    };
    return (
      <View style={[styles.heroRow, style]} accessibilityLabel={`${sign}${parts.symbol}${parts.int}${parts.dec}`}>
        <Text style={[small, { marginRight: 2 }]}>
          {sign}
          {parts.symbol}
        </Text>
        {animate === false ? (
          <Text style={[base, { color: main }, textStyle]}>{parts.int}</Text>
        ) : (
          <RollingNumber text={parts.int} style={[base, { color: main }, textStyle]} />
        )}
        {parts.dec ? <Text style={small}>{parts.dec}</Text> : null}
      </View>
    );
  }

  const t = variant === "row" ? typography.bodyStrong : typography.body;
  return (
    <Text style={[t, tabularNums, { color: main }, textStyle]}>
      {sign}
      {parts.symbol}
      {parts.int}
      {parts.dec ? (
        <Text style={{ color: muted ? main : sub, fontSize: 13 }}>{parts.dec}</Text>
      ) : null}
    </Text>
  );
}

const styles = StyleSheet.create({
  heroRow: { flexDirection: "row", alignItems: "flex-start" },
});

import type { ReactNode } from "react";
import { StyleSheet, View, type ViewStyle } from "react-native";
import { Text } from "@/components/Text";
import { typography, useTheme } from "@/theme";
import type { PaiseMode } from "@/lib/money";
import { Amount } from "./Amount";

interface HeroStatProps {
  label: string;
  value: number;
  /** Secondary line under the number (deltas, counts). */
  sub?: ReactNode;
  income?: boolean;
  animate?: boolean;
  /** Paise on the hero number. Default `never` (spend totals); money owed passes `auto`. */
  paise?: PaiseMode;
  style?: ViewStyle;
}

/**
 * The one hero number per screen (design-system.md §5). It sits directly on
 * `bg` with no card, no gradient and no border. Used for the Home spend, Split
 * owed total, Person balance and split total.
 */
export function HeroStat({ label, value, sub, income, animate, paise, style }: HeroStatProps) {
  const { colors } = useTheme();
  return (
    <View style={[styles.wrap, style]}>
      <Text style={[typography.bodyStrong, { color: colors.textSecondary }]}>{label}</Text>
      <Amount value={value} variant="hero" income={income} animate={animate} paise={paise} />
      {sub != null ? (
        typeof sub === "string" ? (
          <Text style={[typography.footnote, { color: colors.textSecondary }]}>{sub}</Text>
        ) : (
          sub
        )
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 4 },
});

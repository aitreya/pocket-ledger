import { StyleSheet } from "react-native";
import { Text } from "@/components/Text";
import { formatAmount } from "@/lib/money";
import { typography, useTheme } from "@/theme";
import { HeroStat } from "./HeroStat";

interface MonthSummaryProps {
  expense: number;
  income: number;
  net: number;
  /** e.g. "October" → "Spent in October". */
  monthName?: string;
  /** Change vs last month at the same day, as a fraction (0.08 = 8% more). */
  delta?: number | null;
  /** e.g. "September". */
  lastMonthName?: string;
}

/**
 * Home hero: the month's spend as a rolling number on `bg`, with income and
 * what's left as a quiet sub-line. Net is phrased as "left" or "over" in
 * neutral text, never red or green.
 */
export function MonthSummary({ expense, income, net, monthName, delta, lastMonthName }: MonthSummaryProps) {
  const { colors } = useTheme();
  const showIncome = income > 0;
  const showDelta = delta !== null && delta !== undefined && Number.isFinite(delta) && !!lastMonthName;
  const pct = showDelta ? Math.round(Math.abs(delta) * 100) : 0;
  // Spending faster than last month is the only case worth a colour.
  const deltaColor = showDelta && delta > 0.05 ? colors.caution : colors.textSecondary;
  const deltaText = !showDelta
    ? null
    : pct === 0
      ? `Same pace as ${lastMonthName}`
      : `${delta > 0 ? "↑" : "↓"} ${pct}% vs ${lastMonthName}`;
  return (
    <HeroStat
      label={monthName ? `Spent in ${monthName}` : "Spent this month"}
      value={expense}
      sub={
        deltaText || showIncome ? (
          <Text style={[typography.footnote, { color: colors.textSecondary }]}>
            {deltaText ? <Text style={[styles.strong, { color: deltaColor }]}>{deltaText}</Text> : null}
            {deltaText && showIncome ? " · " : null}
            {showIncome ? (
              <>
                <Text style={[styles.strong, { color: colors.positive }]}>+{formatAmount(income, "never")}</Text>
                {" in · "}
                {formatAmount(Math.abs(net), "never")}
                {net >= 0 ? " left" : " over"}
              </>
            ) : null}
          </Text>
        ) : undefined
      }
    />
  );
}

const styles = StyleSheet.create({
  strong: { fontWeight: "500" },
});

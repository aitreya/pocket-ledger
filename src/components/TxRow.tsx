import { StyleSheet, View } from "react-native";
import ReanimatedSwipeable from "react-native-gesture-handler/ReanimatedSwipeable";
import { AppIcon } from "@/components/AppIcon";
import { Text } from "@/components/Text";
import { accountDisplayName } from "@/lib/account";
import { formatTime } from "@/lib/date";
import { haptics } from "@/lib/haptics";
import { displayMerchant } from "@/lib/merchantName";
import { formatAmount } from "@/lib/money";
import { typography, useTheme } from "@/theme";
import { pressScale } from "@/theme/motion";
import type { TransactionWithTags } from "@/types";
import { Amount } from "./Amount";
import { CategoryIcon } from "./CategoryIcon";
import { PressScale } from "./PressScale";

interface TxRowProps {
  tx: TransactionWithTags;
  onPress: () => void;
  onLongPress?: () => void;
  onDelete?: () => void;
  /** Swipe right → split this transaction with someone. */
  onSplit?: () => void;
  /** When false, renders a plain tappable row (no swipe actions). */
  swipeable?: boolean;
}

/** Primary line: the title (normalized for display), falling back to the category. */
export function txRowTitle(tx: TransactionWithTags): string {
  const title = displayMerchant(tx.note);
  return title || tx.categoryName || "Uncategorized";
}

/**
 * Meta line: your share (when split) · category (only when a title is shown) ·
 * account · tags.
 */
export function txRowSecondary(tx: TransactionWithTags): string {
  const parts: string[] = [];
  if (tx.splitCount > 0 && tx.myShare !== null) {
    parts.push(`Your share ${formatAmount(tx.myShare)}`);
  }
  if (tx.note?.trim() && tx.categoryName) parts.push(tx.categoryName);
  if (tx.account) parts.push(accountDisplayName(tx.account));
  if (tx.tags.length) parts.push(tx.tags.map((t) => t.name).join(" · "));
  return parts.join(" · ");
}

/**
 * Ledger row (design-system.md §5.2).
 * - Tap to open. Long-press opens the menu.
 * - Swipe left to delete, right to split.
 * - Amounts use the text color; income is "+₹" in `positive`. Excluded rows recede.
 */
export function TxRow({
  tx,
  onPress,
  onLongPress,
  onDelete,
  onSplit,
  swipeable = true,
}: TxRowProps) {
  const { colors } = useTheme();
  const split = tx.splitCount > 0 && tx.myShare !== null;
  const meta = txRowSecondary(tx);
  // At most one status glyph after the title.
  const status = tx.excluded
    ? "ban-outline"
    : split
      ? "people-outline"
      : tx.reimbursement
        ? "arrow-undo-outline"
        : null;

  const action = (label: string, icon: string, tint: string, onAction?: () => void) => (
    <PressScale
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onAction}
      style={[styles.action, { backgroundColor: colors.surfaceHigh }]}
    >
      <AppIcon name={icon} size={22} color={tint} />
      <Text style={[typography.caption, { color: colors.textSecondary }]}>{label}</Text>
    </PressScale>
  );

  const row = (
    <PressScale
      accessibilityRole="button"
      accessibilityLabel={`${txRowTitle(tx)}, ${tx.type === "CREDIT" ? "received" : "spent"} ${formatAmount(tx.amount)}`}
      onPress={onPress}
      onLongPress={
        onLongPress
          ? () => {
              haptics.longPress();
              onLongPress();
            }
          : undefined
      }
      scaleTo={pressScale.large}
      style={[styles.row, { backgroundColor: colors.bg }]}
      pressedStyle={{ backgroundColor: colors.surface }}
    >
      <View style={tx.excluded ? styles.dim : undefined}>
        <CategoryIcon color={tx.categoryColor} icon={tx.categoryIcon} size={40} />
      </View>
      <View style={styles.mid}>
        <View style={styles.titleRow}>
          <Text
            style={[typography.headline, styles.title, { color: tx.excluded ? colors.textSecondary : colors.text }]}
            numberOfLines={1}
          >
            {txRowTitle(tx)}
          </Text>
          {status ? <AppIcon name={status} size={15} color={colors.textTertiary} /> : null}
        </View>
        {meta ? (
          <Text style={[typography.footnote, { color: colors.textSecondary }]} numberOfLines={1}>
            {meta}
          </Text>
        ) : null}
      </View>
      <View style={styles.right}>
        <Amount value={tx.amount} income={tx.type === "CREDIT"} muted={tx.excluded} />
        <Text style={[typography.caption, { color: colors.textTertiary }]}>
          {formatTime(tx.timestamp)}
        </Text>
      </View>
    </PressScale>
  );

  if (!swipeable || (!onDelete && !onSplit)) return row;

  return (
    <ReanimatedSwipeable
      renderRightActions={onDelete ? () => action("Delete", "trash-outline", colors.negative, onDelete) : undefined}
      renderLeftActions={onSplit ? () => action(split ? "Edit split" : "Split", "people-outline", colors.accent, onSplit) : undefined}
      rightThreshold={44}
      leftThreshold={44}
      overshootRight={false}
      overshootLeft={false}
      onSwipeableWillOpen={() => haptics.threshold()}
      containerStyle={{ backgroundColor: colors.surfaceHigh }}
    >
      {row}
    </ReanimatedSwipeable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingVertical: 10,
    minHeight: 64,
    gap: 12,
  },
  dim: { opacity: 0.55 },
  mid: { flex: 1, gap: 2 },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  title: { flexShrink: 1 },
  right: { alignItems: "flex-end", gap: 2 },
  action: {
    width: 92,
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
  },
});

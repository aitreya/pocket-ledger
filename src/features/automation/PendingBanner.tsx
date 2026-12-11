import { Platform, StyleSheet, View } from "react-native";
import { AppIcon } from "@/components/AppIcon";
import { PressScale } from "@/components/PressScale";
import { Text } from "@/components/Text";
import { useReviewStore } from "@/store/reviewStore";
import { typography, useTheme } from "@/theme";

/**
 * Home "needs attention" slot shown when SMS/email transactions await review.
 * It shows a count only. A ₹ sum of unreviewed messages mixes debits and
 * credits, so it is alarming and meaningless (screenshot-review §2.6).
 */
export function PendingBanner() {
  const { colors } = useTheme();
  const count = useReviewStore((s) => s.pendingCount);
  const open = useReviewStore((s) => s.open);

  if (Platform.OS !== "android" || count <= 0) return null;

  return (
    <PressScale
      accessibilityRole="button"
      accessibilityLabel={`${count} transactions to review`}
      accessibilityLiveRegion="polite"
      onPress={open}
      scaleTo={0.985}
      style={[styles.banner, { backgroundColor: colors.accentSoft }]}
    >
      <View style={[styles.icon, { backgroundColor: colors.accent }]}>
        <AppIcon name="Sparkle" size={18} color={colors.onAccent} weight="fill" />
      </View>
      <Text style={[typography.headline, styles.text, { color: colors.text }]} numberOfLines={1}>
        {count} to review
      </Text>
      <Text style={[typography.bodyStrong, { color: colors.accent }]}>Review</Text>
      <AppIcon name="chevron-forward" size={16} color={colors.accent} />
    </PressScale>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 12,
    paddingLeft: 12,
    paddingRight: 16,
    borderRadius: 20,
  },
  icon: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  text: { flex: 1 },
});

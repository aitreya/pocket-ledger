import { Pressable, StyleSheet, View } from "react-native";
import { AppIcon } from "@/components/AppIcon";
import { PressScale } from "@/components/PressScale";
import { Text } from "@/components/Text";
import { useTheme } from "@/theme";

interface BatchSuggestionCardProps {
  merchant: string;
  count: number;
  onMap: () => void;
  onDismiss: () => void;
}

/**
 * Nudge shown when the same merchant keeps arriving uncategorized. Mapping it
 * once categorizes every future transaction from it. Dismiss snoozes it 30 days.
 */
export function BatchSuggestionCard({ merchant, count, onMap, onDismiss }: BatchSuggestionCardProps) {
  const { colors, typography } = useTheme();
  return (
    <PressScale onPress={onMap} accessibilityRole="button" accessibilityLabel={`Set a category for ${merchant}`}>
      <View style={[styles.card, { backgroundColor: colors.surface }]}>
        <View style={[styles.icon, { backgroundColor: colors.accentSoft }]}>
          <AppIcon name="Sparkle" size={20} color={colors.accent} weight="fill" />
        </View>
        <View style={styles.text}>
          <Text style={[typography.bodyStrong, { color: colors.text }]} numberOfLines={2}>
            {merchant} came up {count} times without a category
          </Text>
          <Text style={[typography.footnote, { color: colors.accent }]}>Set it once for all future ones</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Dismiss suggestion"
          hitSlop={10}
          onPress={onDismiss}
        >
          <AppIcon name="X" size={18} color={colors.textTertiary} />
        </Pressable>
      </View>
    </PressScale>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: "row", alignItems: "center", gap: 14, padding: 16, borderRadius: 20 },
  icon: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  text: { flex: 1, gap: 2 },
});

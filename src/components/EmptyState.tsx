import { StyleSheet, View } from "react-native";
import { AppIcon, type IconName } from "@/components/AppIcon";
import { Text } from "@/components/Text";
import { typography, useTheme } from "@/theme";
import { Button } from "./Button";

interface EmptyStateProps {
  /** Icon name (Phosphor or legacy Ionicons). */
  icon?: IconName;
  /** @deprecated mapped to an icon; emoji are no longer shown. */
  emoji?: string;
  title: string;
  subtitle?: string;
  ctaLabel?: string;
  onCta?: () => void;
}

const EMOJI_ICON: Record<string, IconName> = {
  "🧾": "Receipt",
  "🤝": "Users",
  "👥": "Users",
  "🚫": "Prohibit",
  "🔍": "MagnifyingGlass",
  "🏷️": "Tag",
  "💳": "CreditCard",
  "👤": "User",
  "📭": "Envelope",
  "✉️": "Envelope",
  "🗺️": "GitBranch",
  "🧩": "Wrench",
  "📂": "FileText",
  "🏦": "Bank",
  "🔖": "BookmarkSimple",
  "🧑‍🤝‍🧑": "Users",
  "🧭": "GitBranch",
  "🫥": "User",
};

/**
 * Empty state (design-system.md §5): a duotone icon in a soft accent circle,
 * one headline, one line of text and one action. No emoji.
 */
export function EmptyState({ icon, emoji, title, subtitle, ctaLabel, onCta }: EmptyStateProps) {
  const { colors } = useTheme();
  const name = icon ?? (emoji ? EMOJI_ICON[emoji] : undefined) ?? "Receipt";
  return (
    <View style={styles.root}>
      <View style={[styles.circle, { backgroundColor: colors.accentSoft }]}>
        <AppIcon name={name} size={48} color={colors.accent} weight="duotone" />
      </View>
      <Text style={[typography.headline, styles.center, { color: colors.text }]}>{title}</Text>
      {subtitle ? (
        <Text style={[typography.body, styles.center, { color: colors.textSecondary }]}>{subtitle}</Text>
      ) : null}
      {ctaLabel && onCta ? (
        <View style={styles.cta}>
          <Button label={ctaLabel} variant="secondary" onPress={onCta} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: "center", justifyContent: "center", padding: 32, gap: 8 },
  circle: {
    width: 96,
    height: 96,
    borderRadius: 48,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 8,
  },
  center: { textAlign: "center" },
  cta: { marginTop: 12 },
});

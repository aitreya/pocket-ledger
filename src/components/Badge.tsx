import { StyleSheet, View } from "react-native";
import { AppIcon, type IconName } from "@/components/AppIcon";
import { Text } from "@/components/Text";
import { typography, useTheme } from "@/theme";

/** Two tones only: neutral and accent. Legacy tone names map onto them. */
type BadgeTone =
  | "neutral"
  | "accent"
  /** @deprecated → accent */ | "primary"
  /** @deprecated → accent */ | "pending"
  /** @deprecated → neutral */ | "auto"
  /** @deprecated → neutral */ | "warning"
  /** @deprecated → neutral */ | "govt"
  /** @deprecated → neutral */ | "debit"
  /** @deprecated → neutral */ | "credit";

interface BadgeProps {
  label: string;
  icon?: IconName;
  tone?: BadgeTone;
  /** @deprecated ignored */
  variant?: "filled" | "outline";
  accessibilityLabel?: string;
}

/** Small static pill. Sentence case, quiet. */
export function Badge({ label, icon, tone = "neutral", accessibilityLabel }: BadgeProps) {
  const { colors } = useTheme();
  const accent = tone === "accent" || tone === "primary" || tone === "pending";
  const fg = accent ? colors.accent : colors.textSecondary;
  const bg = accent ? colors.accentSoft : colors.surfaceHigh;
  return (
    <View accessibilityLabel={accessibilityLabel} style={[styles.wrap, { backgroundColor: bg }]}>
      {icon ? <AppIcon name={icon} size={12} color={fg} /> : null}
      <Text style={[typography.caption, { color: fg }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
  },
});

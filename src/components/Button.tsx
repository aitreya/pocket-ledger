import { ActivityIndicator, StyleSheet, type ViewStyle } from "react-native";
import { AppIcon, type IconName } from "@/components/AppIcon";
import { Text } from "@/components/Text";
import { haptics } from "@/lib/haptics";
import { typography, useTheme } from "@/theme";
import { PressScale } from "./PressScale";

/**
 * Button variants:
 * - `primary`: accent pill.
 * - `secondary`: accentSoft with an accent label.
 * - `plain` / `ghost`: accent text.
 * - `destructive`: negative text. Filled red only inside confirm dialogs.
 */
type Variant = "primary" | "secondary" | "plain" | "ghost" | "destructive";

interface ButtonProps {
  label: string;
  onPress: () => void;
  variant?: Variant;
  disabled?: boolean;
  loading?: boolean;
  icon?: IconName;
  fullWidth?: boolean;
  /** Fire the confirm haptic on press (saves, settle up). */
  confirmHaptic?: boolean;
  style?: ViewStyle;
}

export function Button({
  label,
  onPress,
  variant = "primary",
  disabled = false,
  loading = false,
  icon,
  fullWidth = false,
  confirmHaptic = false,
  style,
}: ButtonProps) {
  const { colors } = useTheme();
  const isDisabled = disabled || loading;

  const palette: Record<Variant, { bg: string; fg: string }> = {
    primary: { bg: colors.accent, fg: colors.onAccent },
    secondary: { bg: colors.accentSoft, fg: colors.accent },
    plain: { bg: "transparent", fg: colors.accent },
    ghost: { bg: "transparent", fg: colors.accent },
    destructive: { bg: "transparent", fg: colors.negative },
  };
  const p = isDisabled && variant === "primary"
    ? { bg: colors.surfaceHigh, fg: colors.textTertiary }
    : palette[variant];

  return (
    <PressScale
      accessibilityRole="button"
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      disabled={isDisabled}
      onPress={() => {
        if (confirmHaptic) haptics.confirm();
        onPress();
      }}
      style={[
        styles.base,
        { backgroundColor: p.bg, opacity: isDisabled && variant !== "primary" ? 0.45 : 1 },
        fullWidth && styles.fullWidth,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={p.fg} />
      ) : (
        <>
          {icon ? <AppIcon name={icon} size={18} color={p.fg} /> : null}
          <Text style={[typography.headline, { color: p.fg }]}>{label}</Text>
        </>
      )}
    </PressScale>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 52,
    paddingHorizontal: 22,
    borderRadius: 999,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  fullWidth: { alignSelf: "stretch" },
});

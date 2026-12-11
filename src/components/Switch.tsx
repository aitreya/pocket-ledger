import { useEffect } from "react";
import { Pressable, StyleSheet, type ColorValue } from "react-native";
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { haptics } from "@/lib/haptics";
import { useTheme } from "@/theme";
import { springs, timings } from "@/theme/motion";

interface SwitchProps {
  value: boolean;
  onValueChange?: (value: boolean) => void;
  disabled?: boolean;
  accessibilityLabel?: string;
  /** @deprecated ignored; kept so RN Switch call sites compile unchanged. */
  trackColor?: { false?: ColorValue | null; true?: ColorValue | null };
  /** @deprecated ignored */
  thumbColor?: ColorValue;
}

const W = 50;
const H = 30;
const THUMB = 22;
const INSET = (H - THUMB) / 2;

/**
 * Custom switch (fixes screenshot-review B3: the stock one was invisible when
 * off in dark mode, and showed a dark thumb on violet when on).
 * - Off: `surfaceHigh` track, hairline outline, `textSecondary` thumb.
 * - On: accent track, `onAccent` thumb.
 * The thumb springs; color crossfades.
 */
export function Switch({ value, onValueChange, disabled, accessibilityLabel }: SwitchProps) {
  const { colors } = useTheme();
  const t = useSharedValue(value ? 1 : 0);
  const c = useSharedValue(value ? 1 : 0);

  useEffect(() => {
    t.value = withSpring(value ? 1 : 0, springs.snappy);
    c.value = withTiming(value ? 1 : 0, timings.micro);
  }, [value, t, c]);

  const track = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(c.value, [0, 1], [colors.surfaceHigh, colors.accent]),
    borderColor: interpolateColor(c.value, [0, 1], [colors.separator, colors.accent]),
  }));
  const thumb = useAnimatedStyle(() => ({
    transform: [{ translateX: t.value * (W - THUMB - INSET * 2 - 2) }],
    backgroundColor: interpolateColor(c.value, [0, 1], [colors.textSecondary, colors.onAccent]),
  }));

  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked: value, disabled }}
      accessibilityLabel={accessibilityLabel}
      hitSlop={8}
      disabled={disabled}
      onPress={() => {
        haptics.toggle(!value);
        onValueChange?.(!value);
      }}
      style={disabled ? styles.disabled : undefined}
    >
      <Animated.View style={[styles.track, track]}>
        <Animated.View style={[styles.thumb, thumb]} />
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  track: {
    width: W,
    height: H,
    borderRadius: H / 2,
    borderWidth: 1,
    justifyContent: "center",
    paddingHorizontal: INSET,
  },
  thumb: { width: THUMB, height: THUMB, borderRadius: THUMB / 2 },
  disabled: { opacity: 0.45 },
});

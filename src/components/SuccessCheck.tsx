import { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  Easing,
  runOnJS,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import Svg, { Path } from "react-native-svg";
import { Text } from "@/components/Text";
import { haptics } from "@/lib/haptics";
import { typography, useTheme } from "@/theme";
import { springs } from "@/theme/motion";

const AnimatedPath = Animated.createAnimatedComponent(Path);
const CHECK_LEN = 40;

interface SuccessCheckProps {
  /** Bump to play again (e.g. a counter or timestamp). 0 = hidden. */
  playKey: number;
  label?: string;
  onDone?: () => void;
  /** Fire the confirm haptic (off when the caller already buzzed). */
  haptic?: boolean;
}

/**
 * The celebration moment (motion.md §5): a disc springs in, the check draws
 * itself, a confirm haptic fires, then it fades away. Used for settle-up and
 * "review cleared" only. Doesn't block touches.
 */
export function SuccessCheck({ playKey, label, onDone, haptic = true }: SuccessCheckProps) {
  const { colors } = useTheme();
  const scale = useSharedValue(0);
  const opacity = useSharedValue(0);
  const draw = useSharedValue(CHECK_LEN);

  useEffect(() => {
    if (!playKey) return;
    if (haptic) haptics.confirm();
    scale.value = 0.4;
    draw.value = CHECK_LEN;
    opacity.value = withSequence(
      withTiming(1, { duration: 120 }),
      withDelay(
        1100,
        withTiming(0, { duration: 260 }, (fin) => {
          if (fin && onDone) runOnJS(onDone)();
        })
      )
    );
    scale.value = withSpring(1, springs.bouncy);
    draw.value = withDelay(140, withTiming(0, { duration: 320, easing: Easing.out(Easing.cubic) }));
  }, [playKey, scale, opacity, draw, onDone, haptic]);

  const wrap = useAnimatedStyle(() => ({ opacity: opacity.value }));
  const disc = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const pathProps = useAnimatedProps(() => ({ strokeDashoffset: draw.value }));

  if (!playKey) return null;
  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.center, wrap]}>
      <Animated.View style={[styles.disc, { backgroundColor: colors.accent }, disc]}>
        <Svg width={44} height={44} viewBox="0 0 44 44">
          <AnimatedPath
            d="M11 23 L19 31 L34 14"
            stroke={colors.onAccent}
            strokeWidth={4.5}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
            strokeDasharray={CHECK_LEN}
            animatedProps={pathProps}
          />
        </Svg>
      </Animated.View>
      {label ? (
        <View style={[styles.label, { backgroundColor: colors.surfaceHigh }]}>
          <Text style={[typography.bodyStrong, { color: colors.text }]}>{label}</Text>
        </View>
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: "center", justifyContent: "center", gap: 16 },
  disc: { width: 88, height: 88, borderRadius: 44, alignItems: "center", justifyContent: "center" },
  label: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 999 },
});

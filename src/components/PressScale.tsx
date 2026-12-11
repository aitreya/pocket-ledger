import { useState, type ReactNode } from "react";
import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";
import { haptics } from "@/lib/haptics";
import { pressScale, springs } from "@/theme/motion";

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

type StyleInput = StyleProp<ViewStyle> | ((state: { pressed: boolean }) => StyleProp<ViewStyle>);

interface PressScaleProps extends Omit<PressableProps, "style" | "children"> {
  children: ReactNode;
  /** A style, or a function of `{ pressed }` like `Pressable` accepts. */
  style?: StyleInput;
  /** Extra style while pressed, e.g. a background tint for rows. */
  pressedStyle?: StyleProp<ViewStyle>;
  /** Scale on press-in. Default 0.97; use `pressScale.large` for big cards. */
  scaleTo?: number;
  /** Haptic fired on press. Default none (taps are silent; see motion.md §3). */
  haptic?: keyof typeof haptics | null;
}

/**
 * Shared press feedback (motion.md §2). Scales to 0.97 on press-in with a
 * snappy spring, and springs back with a little bounce. Responds within a
 * frame, so every tappable feels alive.
 */
export function PressScale({
  children,
  style,
  pressedStyle,
  scaleTo = pressScale.default,
  haptic = null,
  onPressIn,
  onPressOut,
  onPress,
  disabled,
  ...rest
}: PressScaleProps) {
  const scale = useSharedValue(1);
  const [pressed, setPressed] = useState(false);
  // Only re-render on press when a pressed look actually depends on it.
  const track = !!pressedStyle || typeof style === "function";
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  return (
    <AnimatedPressable
      {...rest}
      disabled={disabled}
      onPressIn={(e) => {
        scale.value = withSpring(scaleTo, springs.snappy);
        if (track) setPressed(true);
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        scale.value = withSpring(1, springs.bouncy);
        if (track) setPressed(false);
        onPressOut?.(e);
      }}
      onPress={(e) => {
        if (haptic) (haptics[haptic] as () => void)();
        onPress?.(e);
      }}
      style={[
        typeof style === "function" ? style({ pressed }) : style,
        pressed && pressedStyle,
        animated,
      ]}
    >
      {children}
    </AnimatedPressable>
  );
}

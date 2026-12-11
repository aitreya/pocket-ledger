import { useCallback, useRef } from "react";
import { type NativeScrollEvent, type NativeSyntheticEvent, StyleSheet } from "react-native";
import Animated, {
  type SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { AppIcon, type IconName } from "@/components/AppIcon";
import { PressScale } from "@/components/PressScale";
import { shadows, useTheme } from "@/theme";
import { springs } from "@/theme/motion";

const SIZE = 60;
const BOTTOM = 24;

/** Bottom padding a scrolling list needs so its last row clears the FAB. */
export const FAB_CLEARANCE = SIZE + BOTTOM + 20;

interface FABProps {
  onPress: () => void;
  icon?: IconName;
  accessibilityLabel?: string;
  /** From `useFabScroll()`: 0 shown, 1 hidden. Omit for an always-visible FAB. */
  hidden?: SharedValue<number>;
}

/** Floating add button: accent circle, pinned bottom-right above the tab bar. */
export function FAB({
  onPress,
  icon = "Plus",
  accessibilityLabel = "Add transaction",
  hidden,
}: FABProps) {
  const { colors } = useTheme();
  const motion = useAnimatedStyle(() => {
    const h = hidden ? hidden.value : 0;
    return {
      opacity: 1 - h,
      transform: [{ translateY: h * (SIZE + BOTTOM) }, { scale: 1 - h * 0.3 }],
    };
  });

  return (
    <Animated.View style={[styles.wrap, motion]} pointerEvents="box-none">
      <PressScale
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        onPress={onPress}
        scaleTo={0.94}
        haptic="select"
        style={[styles.fab, shadows.floating, { backgroundColor: colors.accent }]}
      >
        <AppIcon name={icon} size={26} weight="bold" color={colors.onAccent} />
      </PressScale>
    </Animated.View>
  );
}

/**
 * Hides the FAB while scrolling down and brings it back on any scroll up or at
 * the top. Pass `onScroll` to the list (with `scrollEventThrottle={32}`) and
 * `hidden` to `<FAB>`.
 */
export function useFabScroll() {
  const hidden = useSharedValue(0);
  const lastY = useRef(0);
  const isHidden = useRef(false);

  const onScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
      const y = contentOffset.y;
      const dy = y - lastY.current;
      lastY.current = y;
      const atBottom = y + layoutMeasurement.height >= contentSize.height - 8;
      let next = isHidden.current;
      if (y <= 24 || atBottom) next = false;
      else if (dy > 8) next = true;
      else if (dy < -8) next = false;
      if (next !== isHidden.current) {
        isHidden.current = next;
        hidden.value = withSpring(next ? 1 : 0, springs.smooth);
      }
    },
    [hidden]
  );

  return { hidden, onScroll };
}

const styles = StyleSheet.create({
  wrap: { position: "absolute", right: 20, bottom: BOTTOM },
  fab: {
    width: SIZE,
    height: SIZE,
    borderRadius: SIZE / 2,
    alignItems: "center",
    justifyContent: "center",
  },
});

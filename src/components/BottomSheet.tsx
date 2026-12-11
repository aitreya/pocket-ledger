import { type ReactNode, useEffect, useState } from "react";
import { Keyboard, Modal, Pressable, StyleSheet, View } from "react-native";
import { Gesture, GestureDetector, GestureHandlerRootView } from "react-native-gesture-handler";
import Animated, {
  Extrapolation,
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text } from "@/components/Text";
import { useTheme } from "@/theme";
import { springs } from "@/theme/motion";

interface BottomSheetProps {
  visible: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
}

/** Off-screen start position until the sheet has measured itself. */
const OFFSCREEN = 900;
/** Drag past this share of the sheet's height, or flick faster, to dismiss. */
const DISMISS_FRACTION = 0.3;
const DISMISS_VELOCITY = 900;

/**
 * Shared slide-up sheet (motion.md: "sheets spring, drag to dismiss").
 * - Opens on the `smooth` spring; the backdrop fades with the sheet's position.
 * - Drag the handle or title down to dismiss; a fast flick also dismisses.
 *   (Content stays scrollable, so the drag zone is the header only.)
 * - Tap the backdrop or press Back to close.
 * - Sits above the software keyboard.
 */
export function BottomSheet({ visible, onClose, title, children }: BottomSheetProps) {
  const { colors, typography } = useTheme();
  const insets = useSafeAreaInsets();
  const [mounted, setMounted] = useState(visible);
  const [kbHeight, setKbHeight] = useState(0);
  const translateY = useSharedValue(OFFSCREEN);
  const height = useSharedValue(OFFSCREEN);

  // Lift the sheet above the software keyboard (KeyboardAvoidingView is
  // unreliable inside a Modal, so track the height manually).
  useEffect(() => {
    const showSub = Keyboard.addListener("keyboardDidShow", (e) =>
      setKbHeight(e.endCoordinates.height)
    );
    const hideSub = Keyboard.addListener("keyboardDidHide", () => setKbHeight(0));
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  useEffect(() => {
    if (visible) {
      setMounted(true);
      translateY.value = withSpring(0, springs.smooth);
    } else if (mounted) {
      translateY.value = withTiming(height.value, { duration: 200 }, (finished) => {
        if (finished) runOnJS(setMounted)(false);
      });
    }
  }, [visible, mounted, translateY, height]);

  const drag = Gesture.Pan()
    .activeOffsetY([-8, 8])
    .onUpdate((e) => {
      // Resist dragging up past the open position.
      translateY.value = e.translationY > 0 ? e.translationY : e.translationY * 0.15;
    })
    .onEnd((e) => {
      const dismiss =
        e.translationY > height.value * DISMISS_FRACTION || e.velocityY > DISMISS_VELOCITY;
      if (dismiss) {
        translateY.value = withSpring(height.value, {
          ...springs.smooth,
          velocity: e.velocityY,
          overshootClamping: true,
        });
        runOnJS(onClose)();
      } else {
        translateY.value = withSpring(0, { ...springs.bouncy, velocity: e.velocityY });
      }
    });

  const sheetStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.value }],
  }));
  const backdropStyle = useAnimatedStyle(() => ({
    opacity: interpolate(translateY.value, [0, height.value], [1, 0], Extrapolation.CLAMP),
  }));

  if (!mounted) return null;

  return (
    <Modal
      transparent
      visible={mounted}
      onRequestClose={onClose}
      animationType="none"
      statusBarTranslucent
      navigationBarTranslucent
    >
      <GestureHandlerRootView style={StyleSheet.absoluteFill}>
        <Animated.View
          style={[StyleSheet.absoluteFill, { backgroundColor: colors.scrim }, backdropStyle]}
        >
          <Pressable accessibilityLabel="Dismiss" style={StyleSheet.absoluteFill} onPress={onClose} />
        </Animated.View>
        <Animated.View
          onLayout={(e) => {
            height.value = e.nativeEvent.layout.height;
          }}
          style={[
            styles.sheet,
            {
              backgroundColor: colors.surfaceHigh,
              // When the keyboard is up, sit just above it; otherwise honor the
              // navigation-bar inset.
              bottom: kbHeight,
              paddingBottom: kbHeight > 0 ? 16 : insets.bottom + 16,
            },
            sheetStyle,
          ]}
        >
          <GestureDetector gesture={drag}>
            <View style={styles.dragZone}>
              <View style={[styles.handle, { backgroundColor: colors.separator }]} />
              {title ? (
                <Text
                  accessibilityRole="header"
                  style={[typography.headline, styles.title, { color: colors.text }]}
                >
                  {title}
                </Text>
              ) : null}
            </View>
          </GestureDetector>
          {children}
        </Animated.View>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  sheet: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    maxHeight: "88%",
    paddingHorizontal: 16,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
  },
  dragZone: { paddingTop: 10, paddingBottom: 4 },
  handle: {
    alignSelf: "center",
    width: 36,
    height: 4,
    borderRadius: 2,
    marginBottom: 14,
  },
  title: { fontSize: 20, lineHeight: 26, marginBottom: 12, paddingHorizontal: 4 },
});

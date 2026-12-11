import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { Pressable, StyleSheet } from "react-native";
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { AppIcon } from "@/components/AppIcon";
import { TAB_BAR_HEIGHT } from "@/components/TabBar";
import { springs, timings } from "@/theme/motion";
import { Text } from "@/components/Text";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "@/theme";

type ToastType = "success" | "error" | "info";

export interface ToastOptions {
  message: string;
  type?: ToastType;
  actionLabel?: string;
  onAction?: () => void;
  /** ms; defaults to 5000 with an action, 3000 otherwise. */
  duration?: number;
}

const ToastContext = createContext<(opts: ToastOptions) => void>(() => {});

/** `const toast = useToast(); toast({ message, actionLabel, onAction })`. */
export function useToast() {
  return useContext(ToastContext);
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [toast, setToast] = useState<ToastOptions | null>(null);
  const anim = useSharedValue(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const hide = useCallback(() => {
    anim.value = withTiming(0, timings.fadeOut, (finished) => {
      if (finished) runOnJS(setToast)(null);
    });
  }, [anim]);

  const show = useCallback((opts: ToastOptions) => {
    setToast(opts);
  }, []);

  useEffect(() => {
    if (!toast) return;
    anim.value = 0;
    anim.value = withSpring(1, springs.smooth);
    const d = toast.duration ?? (toast.actionLabel ? 5000 : 3000);
    timer.current = setTimeout(hide, d);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [toast, anim, hide]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: Math.min(1, anim.value * 1.4),
    transform: [
      { translateY: (1 - anim.value) * 24 },
      { scale: 0.96 + anim.value * 0.04 },
    ],
  }));

  const onActionPress = () => {
    if (timer.current) clearTimeout(timer.current);
    const cb = toast?.onAction;
    hide();
    cb?.();
  };

  const icon =
    toast?.type === "error" ? "WarningCircle" : toast?.type === "info" ? "Info" : "CheckCircle";
  const iconColor =
    toast?.type === "error" ? colors.negative : toast?.type === "info" ? colors.accent : colors.positive;

  return (
    <ToastContext.Provider value={show}>
      {children}
      {toast ? (
        <Animated.View
          pointerEvents="box-none"
          style={[styles.wrap, { bottom: insets.bottom + TAB_BAR_HEIGHT + 8 }, animStyle]}
        >
          <Animated.View
            accessibilityLiveRegion="polite"
            style={[styles.toast, { backgroundColor: colors.surfaceHigh }]}
          >
            <AppIcon name={icon} size={20} weight="fill" color={iconColor} />
            <Text style={[styles.message, { color: colors.text }]} numberOfLines={2}>
              {toast.message}
            </Text>
            {toast.actionLabel ? (
              <Pressable accessibilityRole="button" hitSlop={10} onPress={onActionPress}>
                <Text style={[styles.action, { color: colors.accent }]}>
                  {toast.actionLabel}
                </Text>
              </Pressable>
            ) : null}
          </Animated.View>
        </Animated.View>
      ) : null}
    </ToastContext.Provider>
  );
}

const styles = StyleSheet.create({
  wrap: { position: "absolute", left: 20, right: 20, alignItems: "center" },
  toast: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "stretch",
    minHeight: 52,
    paddingVertical: 12,
    paddingLeft: 16,
    paddingRight: 18,
    borderRadius: 999,
    gap: 12,
    elevation: 3,
  },
  message: { flex: 1, fontSize: 15, lineHeight: 20, fontWeight: "500" },
  action: { fontSize: 15, fontWeight: "600" },
});

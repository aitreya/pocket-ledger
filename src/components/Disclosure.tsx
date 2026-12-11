import { useState, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  FadeIn,
  FadeOut,
  LinearTransition,
  useAnimatedStyle,
  withSpring,
} from "react-native-reanimated";
import { AppIcon } from "@/components/AppIcon";
import { PressScale } from "@/components/PressScale";
import { Text } from "@/components/Text";
import { springs } from "@/theme/motion";
import { useTheme } from "@/theme";

interface DisclosureProps {
  /** Collapsed label, e.g. "More details". */
  label?: string;
  /** Short summary shown next to the label while collapsed, e.g. "2 tags · Card". */
  summary?: string;
  defaultOpen?: boolean;
  children: ReactNode;
}

/** "More details" collapsible: hides rarely used fields until asked for. */
export function Disclosure({
  label = "More details",
  summary,
  defaultOpen = false,
  children,
}: DisclosureProps) {
  const { colors, typography } = useTheme();
  const [open, setOpen] = useState(defaultOpen);
  const caret = useAnimatedStyle(() => ({
    transform: [{ rotate: withSpring(open ? "180deg" : "0deg", springs.snappy) }],
  }));

  return (
    <Animated.View layout={LinearTransition.springify().damping(26).stiffness(260)}>
      <PressScale
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen((v) => !v)}
        haptic="select"
        scaleTo={0.985}
        style={styles.header}
      >
        <Text style={[typography.bodyStrong, { color: colors.accent }]}>{label}</Text>
        {!open && summary ? (
          <Text
            style={[typography.footnote, styles.summary, { color: colors.textTertiary }]}
            numberOfLines={1}
          >
            {summary}
          </Text>
        ) : (
          <View style={styles.summary} />
        )}
        <Animated.View style={caret}>
          <AppIcon name="CaretDown" size={16} color={colors.accent} weight="bold" />
        </Animated.View>
      </PressScale>
      {open ? (
        <Animated.View entering={FadeIn.duration(200)} exiting={FadeOut.duration(140)}>
          {children}
        </Animated.View>
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 14,
    paddingHorizontal: 4,
  },
  summary: { flex: 1 },
});

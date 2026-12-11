import { useEffect } from "react";
import { StyleSheet, View, type StyleProp, type TextStyle } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSpring,
} from "react-native-reanimated";
import { Text } from "@/components/Text";
import { springs } from "@/theme/motion";

const DIGITS = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"];
const STAGGER_MS = 25;

interface RollingNumberProps {
  /** Pre-formatted text, e.g. "1,24,500". Digits roll; other characters are static. */
  text: string;
  style?: StyleProp<TextStyle>;
}

/**
 * Per-digit rolling counter (motion.md §2, "Home hero amount"). Each digit is a
 * vertical strip of 0–9 springing to its value, staggered right-to-left.
 * On first mount it rolls up from 0. Columns are keyed by position from the
 * right, so 999 → 1,000 only adds columns on the left.
 *
 * Uses tabular figures so every column has the same width.
 */
export function RollingNumber({ text, style }: RollingNumberProps) {
  const flat = StyleSheet.flatten([style, styles.tabular]) as TextStyle;
  const lineHeight = flat.lineHeight ?? Math.round((flat.fontSize ?? 15) * 1.15);
  const chars = text.split("");

  return (
    <View
      style={styles.row}
      accessible
      accessibilityRole="text"
      accessibilityLabel={text}
    >
      {chars.map((ch, i) => {
        const fromRight = chars.length - 1 - i;
        return /\d/.test(ch) ? (
          <Digit
            key={`d${fromRight}`}
            digit={Number(ch)}
            order={fromRight}
            lineHeight={lineHeight}
            style={flat}
          />
        ) : (
          <Text key={`s${fromRight}`} style={[flat, { lineHeight }]}>
            {ch}
          </Text>
        );
      })}
    </View>
  );
}

function Digit({
  digit,
  order,
  lineHeight,
  style,
}: {
  digit: number;
  order: number;
  lineHeight: number;
  style: TextStyle;
}) {
  const pos = useSharedValue(0);

  useEffect(() => {
    pos.value = withDelay(order * STAGGER_MS, withSpring(digit, springs.gentle));
  }, [digit, order, pos]);

  const strip = useAnimatedStyle(() => ({
    transform: [{ translateY: -pos.value * lineHeight }],
  }));

  return (
    <View style={{ height: lineHeight, overflow: "hidden" }} importantForAccessibility="no-hide-descendants">
      <Animated.View style={strip}>
        {DIGITS.map((d) => (
          <Text key={d} style={[style, { lineHeight, height: lineHeight }]}>
            {d}
          </Text>
        ))}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row" },
  tabular: { fontVariant: ["tabular-nums"] },
});

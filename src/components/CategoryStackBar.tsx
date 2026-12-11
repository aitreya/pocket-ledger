import { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { resolveCategoryColor } from "@/lib/categoryPalette";
import { useTheme } from "@/theme";

export interface StackSegment {
  key: string;
  /** Stored category colour (null = neutral). */
  color: string | null;
  value: number;
}

interface Props {
  segments: StackSegment[];
  /** Changes when the month changes, to replay the grow-in. */
  drawKey: string;
}

const HEIGHT = 10;

/** One horizontal bar split by category share. Grows in from the left. */
export function CategoryStackBar({ segments, drawKey }: Props) {
  const { colors, dark } = useTheme();
  const total = segments.reduce((s, x) => s + x.value, 0);
  const grow = useSharedValue(0);

  useEffect(() => {
    grow.value = 0;
    grow.value = withTiming(1, { duration: 650, easing: Easing.out(Easing.cubic) });
  }, [drawKey, grow]);

  const style = useAnimatedStyle(() => ({ width: `${grow.value * 100}%` }));

  if (total <= 0) return null;
  return (
    <View style={[styles.track, { backgroundColor: colors.surfaceHigh }]}>
      <Animated.View style={[styles.row, style]}>
        {segments.map((s) => (
          <View
            key={s.key}
            style={{
              flex: s.value / total,
              backgroundColor: s.color === null && s.key === "__other__"
                ? colors.textTertiary
                : resolveCategoryColor(s.color, dark).glyph,
            }}
          />
        ))}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  track: { height: HEIGHT, borderRadius: HEIGHT / 2, overflow: "hidden" },
  row: { flexDirection: "row", height: HEIGHT, gap: 2, overflow: "hidden", borderRadius: HEIGHT / 2 },
});

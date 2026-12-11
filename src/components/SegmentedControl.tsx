import { useEffect, useState } from "react";
import { Pressable, StyleSheet, View, type ViewStyle } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";
import { Text } from "@/components/Text";
import { haptics } from "@/lib/haptics";
import { typography, useTheme } from "@/theme";
import { springs } from "@/theme/motion";

export interface Segment<T extends string> {
  label: string;
  value: T;
  /** @deprecated ignored; segments are neutral (money isn't a traffic light). */
  activeColor?: string;
}

interface SegmentedControlProps<T extends string> {
  segments: Segment<T>[];
  value: T;
  onChange: (value: T) => void;
  style?: ViewStyle;
}

const PAD = 3;

/**
 * Neutral segmented control. The thumb slides between segments with a snappy
 * spring, and each change fires a selection tick.
 */
export function SegmentedControl<T extends string>({
  segments,
  value,
  onChange,
  style,
}: SegmentedControlProps<T>) {
  const { colors, dark } = useTheme();
  const [width, setWidth] = useState(0);
  const index = Math.max(0, segments.findIndex((s) => s.value === value));
  const segW = width > 0 ? (width - PAD * 2) / segments.length : 0;
  const x = useSharedValue(index * segW);

  useEffect(() => {
    x.value = withSpring(index * segW, springs.snappy);
  }, [index, segW, x]);

  const thumb = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));

  return (
    <View
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={[styles.track, { backgroundColor: colors.surfaceHigh }, style]}
    >
      {segW > 0 ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.thumb,
            { width: segW, backgroundColor: dark ? colors.separator : colors.surface },
            thumb,
          ]}
        />
      ) : null}
      {segments.map((seg) => {
        const active = seg.value === value;
        return (
          <Pressable
            key={seg.value}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            onPress={() => {
              if (!active) {
                haptics.select();
                onChange(seg.value);
              }
            }}
            style={styles.segment}
          >
            <Text
              style={[
                active ? typography.bodyStrong : typography.body,
                { color: active ? colors.text : colors.textSecondary },
              ]}
            >
              {seg.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: { flexDirection: "row", padding: PAD, borderRadius: 14 },
  thumb: {
    position: "absolute",
    top: PAD,
    bottom: PAD,
    left: PAD,
    borderRadius: 11,
  },
  segment: { flex: 1, minHeight: 40, alignItems: "center", justifyContent: "center" },
});

import type { Tabs } from "expo-router";
import { type ComponentProps, useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";
import { PressScale } from "@/components/PressScale";
import { Text } from "@/components/Text";
import { haptics } from "@/lib/haptics";
import { useTheme } from "@/theme";
import { springs } from "@/theme/motion";

export type TabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>["tabBar"]>>[0];

const PILL_W = 64;
const PILL_H = 32;

/** Height of the bar above the navigation inset (padding + pill + gap + label). */
export const TAB_BAR_HEIGHT = 10 + PILL_H + 4 + 16 + 10;

/**
 * Custom bottom tab bar (design-system.md §5.1).
 * - Chrome surface, always shows icon + label.
 * - An accent pill springs between tabs; the selected icon fills in.
 * - `tabBarBadge` renders as a quiet accent count.
 */
export function TabBar({ state, descriptors, navigation, insets }: TabBarProps) {
  const { colors, typography } = useTheme();
  const [width, setWidth] = useState(0);
  const count = state.routes.length;
  const slot = width / Math.max(1, count);
  const pillX = useSharedValue(-1);

  useEffect(() => {
    if (!width) return;
    const target = state.index * slot + (slot - PILL_W) / 2;
    // First layout: jump into place; afterwards spring between tabs.
    pillX.value = pillX.value < 0 ? target : withSpring(target, springs.snappy);
  }, [state.index, slot, width, pillX]);

  const pillStyle = useAnimatedStyle(() => ({
    opacity: pillX.value < 0 ? 0 : 1,
    transform: [{ translateX: pillX.value }],
  }));

  return (
    <View
      style={[
        styles.bar,
        {
          backgroundColor: colors.surface,
          borderTopColor: colors.separator,
          paddingBottom: insets.bottom + 10,
        },
      ]}
    >
      <View style={styles.row} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        <Animated.View
          pointerEvents="none"
          style={[styles.pill, { backgroundColor: colors.accentSoft }, pillStyle]}
        />
        {state.routes.map((route, index) => {
          const { options } = descriptors[route.key];
          const focused = state.index === index;
          const label = typeof options.title === "string" ? options.title : route.name;
          const tint = focused ? colors.accent : colors.textSecondary;
          const badge = options.tabBarBadge;

          const onPress = () => {
            const event = navigation.emit({
              type: "tabPress",
              target: route.key,
              canPreventDefault: true,
            });
            if (!focused && !event.defaultPrevented) {
              haptics.select();
              navigation.navigate(route.name, route.params);
            }
          };

          return (
            <PressScale
              key={route.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: focused }}
              accessibilityLabel={
                badge !== undefined ? `${label}, ${badge} to review` : label
              }
              onPress={onPress}
              onLongPress={() => navigation.emit({ type: "tabLongPress", target: route.key })}
              scaleTo={0.92}
              style={styles.item}
            >
              <View style={styles.iconSlot}>
                {options.tabBarIcon?.({ focused, color: tint, size: 24 })}
                {badge !== undefined ? (
                  <View style={[styles.badge, { backgroundColor: colors.accent }]}>
                    <Text style={[styles.badgeText, { color: colors.onAccent }]}>{badge}</Text>
                  </View>
                ) : null}
              </View>
              <Text
                numberOfLines={1}
                style={[
                  typography.caption,
                  { color: focused ? colors.text : colors.textSecondary },
                ]}
              >
                {label}
              </Text>
            </PressScale>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 10 },
  row: { flexDirection: "row" },
  pill: {
    position: "absolute",
    top: 0,
    left: 0,
    width: PILL_W,
    height: PILL_H,
    borderRadius: PILL_H / 2,
  },
  item: { flex: 1, alignItems: "center", gap: 4 },
  iconSlot: { height: PILL_H, width: PILL_W, alignItems: "center", justifyContent: "center" },
  badge: {
    position: "absolute",
    top: 0,
    left: PILL_W / 2 + 6,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 5,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeText: { fontSize: 11, lineHeight: 14, fontWeight: "600" },
});

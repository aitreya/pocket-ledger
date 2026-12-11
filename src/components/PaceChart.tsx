import { useEffect, useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  Easing,
  runOnJS,
  useAnimatedProps,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import Svg, { Circle, Line, Path } from "react-native-svg";
import { Text } from "@/components/Text";
import { haptics } from "@/lib/haptics";
import { formatAmount } from "@/lib/money";
import { tabularNums, useTheme } from "@/theme";

const AnimatedPath = Animated.createAnimatedComponent(Path);

const HEIGHT = 120;
const PAD_TOP = 10;

interface PaceChartProps {
  /** Running total for this month, one entry per day of the month. */
  thisMonth: number[];
  /** Running total for last month, one entry per day of that month. */
  lastMonth: number[];
  /** Days of this month to draw (today's day number, or the whole month). */
  elapsed: number;
  /** Labels, e.g. "Oct" and "Sep". */
  thisLabel: string;
  lastLabel: string;
  /** Changes whenever the month changes, to replay the draw-in. */
  drawKey: string;
}

/**
 * Cumulative spend this month (accent line + soft fill) against last month
 * (dashed ghost). Draws in on mount and on month change. Drag across it to
 * read any day.
 */
export function PaceChart({ thisMonth, lastMonth, elapsed, thisLabel, lastLabel, drawKey }: PaceChartProps) {
  const { colors, typography } = useTheme();
  const [width, setWidth] = useState(0);
  const [sel, setSel] = useState<number | null>(null);
  const progress = useSharedValue(0);

  const days = thisMonth.length;
  // No spending last month: drop the ghost line and its legend entry.
  const hasLast = (lastMonth[lastMonth.length - 1] ?? 0) > 0;
  const shown = Math.max(0, Math.min(elapsed, days));

  const geo = useMemo(() => {
    if (!width || days < 2) return null;
    const max = Math.max(1, thisMonth[shown - 1] ?? 0, hasLast ? (lastMonth[lastMonth.length - 1] ?? 0) : 0) * 1.08;
    const x = (i: number) => (i / (days - 1)) * width;
    const y = (v: number) => PAD_TOP + (HEIGHT - PAD_TOP) * (1 - v / max);
    const pts = (arr: number[], n: number) =>
      arr.slice(0, n).map((v, i) => [Math.min(width, x(i)), y(v)] as const);
    const toPath = (p: readonly (readonly [number, number])[]) =>
      p.map(([px, py], i) => `${i ? "L" : "M"}${px.toFixed(1)},${py.toFixed(1)}`).join(" ");

    const thisPts = pts(thisMonth, shown);
    const lastPts = pts(lastMonth, Math.min(lastMonth.length, days));
    let length = 0;
    for (let i = 1; i < thisPts.length; i++) {
      length += Math.hypot(thisPts[i][0] - thisPts[i - 1][0], thisPts[i][1] - thisPts[i - 1][1]);
    }
    const line = toPath(thisPts);
    const area =
      thisPts.length > 1
        ? `${line} L${thisPts[thisPts.length - 1][0].toFixed(1)},${HEIGHT} L0,${HEIGHT} Z`
        : "";
    return { x, y, line, area, ghost: toPath(lastPts), length: Math.max(1, length), end: thisPts[thisPts.length - 1] };
  }, [width, days, shown, thisMonth, lastMonth, hasLast]);

  useEffect(() => {
    progress.value = 0;
    progress.value = withTiming(1, { duration: 700, easing: Easing.out(Easing.cubic) });
  }, [drawKey, progress]);

  const lineProps = useAnimatedProps(() => ({
    strokeDashoffset: (geo?.length ?? 0) * (1 - progress.value),
  }));
  const areaProps = useAnimatedProps(() => ({ fillOpacity: 0.14 * progress.value }));
  const dotProps = useAnimatedProps(() => ({ opacity: progress.value > 0.95 ? 1 : 0 }));

  const pick = (px: number) => {
    if (!width || shown === 0) return;
    const i = Math.max(0, Math.min(shown - 1, Math.round((px / width) * (days - 1))));
    setSel((prev) => {
      if (prev !== i) haptics.select();
      return i;
    });
  };
  const clearSoon = () => setTimeout(() => setSel(null), 2000);
  // Sideways drag scrubs; vertical movement falls through to the page scroll.
  const pan = Gesture.Pan()
    .activeOffsetX([-8, 8])
    .failOffsetY([-12, 12])
    .onStart((e) => runOnJS(pick)(e.x))
    .onUpdate((e) => runOnJS(pick)(e.x))
    .onEnd(() => runOnJS(setSel)(null));
  const tap = Gesture.Tap().onEnd((e) => {
    runOnJS(pick)(e.x);
    runOnJS(clearSoon)();
  });
  const scrub = Gesture.Exclusive(pan, tap);

  const selDaily = sel === null ? 0 : (thisMonth[sel] ?? 0) - (sel > 0 ? (thisMonth[sel - 1] ?? 0) : 0);

  return (
    <View style={styles.wrap}>
      <View style={styles.header}>
        {sel === null ? (
          <View style={styles.legend}>
            <View style={[styles.swatch, { backgroundColor: colors.accent }]} />
            <Text style={[typography.footnote, { color: colors.textSecondary }]}>{thisLabel}</Text>
            {hasLast ? (
              <>
                <View style={[styles.swatch, styles.dashed, { borderColor: colors.textTertiary }]} />
                <Text style={[typography.footnote, { color: colors.textSecondary }]}>{lastLabel}</Text>
              </>
            ) : null}
          </View>
        ) : (
          <Text style={[typography.footnote, tabularNums, { color: colors.text }]}>
            {sel + 1} {thisLabel} · {formatAmount(selDaily, "never")} that day ·{" "}
            {formatAmount(thisMonth[sel] ?? 0, "never")} so far
          </Text>
        )}
      </View>

      <GestureDetector gesture={scrub}>
        <View
          style={{ height: HEIGHT }}
          onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
          accessible
          accessibilityRole="image"
          accessibilityLabel={hasLast ? `Spending so far this month compared with ${lastLabel}` : "Spending so far this month"}
        >
          {geo ? (
            <Svg width={width} height={HEIGHT}>
              <Line x1={0} x2={width} y1={HEIGHT - 0.5} y2={HEIGHT - 0.5} stroke={colors.separator} strokeWidth={1} />
              {hasLast ? <Path d={geo.ghost} stroke={colors.textTertiary} strokeWidth={1.5} strokeDasharray="4 5" fill="none" opacity={0.7} /> : null}
              {geo.area ? <AnimatedPath d={geo.area} fill={colors.accent} animatedProps={areaProps} /> : null}
              <AnimatedPath
                d={geo.line}
                stroke={colors.accent}
                strokeWidth={2.25}
                strokeLinejoin="round"
                strokeLinecap="round"
                fill="none"
                strokeDasharray={`${geo.length} ${geo.length}`}
                animatedProps={lineProps}
              />
              {sel !== null ? (
                <>
                  <Line x1={geo.x(sel)} x2={geo.x(sel)} y1={0} y2={HEIGHT} stroke={colors.textTertiary} strokeWidth={1} />
                  <Circle cx={geo.x(sel)} cy={geo.y(thisMonth[sel] ?? 0)} r={4.5} fill={colors.accent} stroke={colors.bg} strokeWidth={2} />
                </>
              ) : geo.end ? (
                <AnimatedCircle cx={geo.end[0]} cy={geo.end[1]} r={4.5} fill={colors.accent} stroke={colors.bg} strokeWidth={2} animatedProps={dotProps} />
              ) : null}
            </Svg>
          ) : null}
        </View>
      </GestureDetector>

      <View style={styles.axis}>
        <Text style={[typography.caption, { color: colors.textTertiary }]}>1 {thisLabel}</Text>
        <Text style={[typography.caption, { color: colors.textTertiary }]}>
          {days} {thisLabel}
        </Text>
      </View>
    </View>
  );
}

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  header: { minHeight: 18, justifyContent: "center" },
  legend: { flexDirection: "row", alignItems: "center", gap: 6 },
  swatch: { width: 14, height: 3, borderRadius: 2, marginLeft: 4 },
  dashed: { height: 0, borderTopWidth: 2, borderStyle: "dashed", backgroundColor: "transparent" },
  axis: { flexDirection: "row", justifyContent: "space-between" },
});

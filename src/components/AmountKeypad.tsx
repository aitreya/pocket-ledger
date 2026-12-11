import { StyleSheet, View } from "react-native";
import Animated, { SlideInDown, SlideOutDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppIcon } from "@/components/AppIcon";
import { PressScale } from "@/components/PressScale";
import { Text } from "@/components/Text";
import { haptics } from "@/lib/haptics";
import { sanitizeAmountInput } from "@/lib/money";
import { tabularNums, typography, useTheme } from "@/theme";

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "del"] as const;

interface AmountKeypadProps {
  value: string;
  onChange: (next: string) => void;
  /** Hides the keypad ("Done"). */
  onDone: () => void;
}

/**
 * In-app number pad for the amount. Faster than the system keyboard and keeps
 * the rest of the form visible. Spec: plan/redesign/screens.md §6.
 * Long-press ⌫ clears the amount.
 */
export function AmountKeypad({ value, onChange, onDone }: AmountKeypadProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  const press = (k: (typeof KEYS)[number]) => {
    haptics.key();
    if (k === "del") onChange(value.slice(0, -1));
    else onChange(sanitizeAmountInput(value === "" && k === "." ? "0." : value + k));
  };

  return (
    <Animated.View
      entering={SlideInDown.springify().damping(28).stiffness(300)}
      exiting={SlideOutDown.duration(160)}
      style={[
        styles.wrap,
        { backgroundColor: colors.surface, paddingBottom: insets.bottom + 8 },
      ]}
    >
      <View style={styles.bar}>
        <PressScale accessibilityRole="button" onPress={onDone} hitSlop={10} haptic={null}>
          <Text style={[typography.bodyStrong, { color: colors.accent }]}>Done</Text>
        </PressScale>
      </View>
      <View style={styles.grid}>
        {KEYS.map((k) => (
          <PressScale
            key={k}
            accessibilityRole="button"
            accessibilityLabel={k === "del" ? "Delete digit" : k === "." ? "Decimal point" : k}
            onPress={() => press(k)}
            onLongPress={
              k === "del"
                ? () => {
                    haptics.longPress();
                    onChange("");
                  }
                : undefined
            }
            haptic={null}
            scaleTo={0.92}
            style={styles.key}
            pressedStyle={{ backgroundColor: colors.surfaceHigh }}
          >
            {k === "del" ? (
              <AppIcon name="Backspace" size={26} color={colors.text} />
            ) : (
              <Text style={[styles.digit, tabularNums, { color: colors.text }]}>{k}</Text>
            )}
          </PressScale>
        ))}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 12,
    paddingTop: 6,
  },
  bar: { flexDirection: "row", justifyContent: "flex-end", paddingHorizontal: 12, paddingVertical: 8 },
  grid: { flexDirection: "row", flexWrap: "wrap" },
  key: {
    width: "33.333%",
    height: 58,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 18,
  },
  digit: { fontSize: 26, lineHeight: 32, fontWeight: "500" },
});

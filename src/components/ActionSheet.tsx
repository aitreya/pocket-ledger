import { StyleSheet, View } from "react-native";
import { AppIcon, type IconName } from "@/components/AppIcon";
import { PressScale } from "@/components/PressScale";
import { Text } from "@/components/Text";
import { haptics } from "@/lib/haptics";
import { useTheme } from "@/theme";
import { BottomSheet } from "./BottomSheet";

export interface SheetAction {
  key: string;
  label: string;
  icon: IconName;
  destructive?: boolean;
  onPress: () => void;
}

interface ActionSheetProps {
  visible: boolean;
  onClose: () => void;
  /** Shown as the sheet title, e.g. the merchant name. */
  title?: string;
  /** Second line under the title, e.g. "₹275 · 28 Oct". */
  subtitle?: string;
  actions: SheetAction[];
}

/** Long-press menu: a short list of actions. Closes before running the action. */
export function ActionSheet({ visible, onClose, title, subtitle, actions }: ActionSheetProps) {
  const { colors, typography } = useTheme();
  return (
    <BottomSheet visible={visible} onClose={onClose} title={title}>
      {subtitle ? (
        <Text style={[typography.footnote, styles.subtitle, { color: colors.textSecondary }]}>
          {subtitle}
        </Text>
      ) : null}
      <View style={styles.list}>
        {actions.map((a) => {
          const tint = a.destructive ? colors.negative : colors.text;
          return (
            <PressScale
              key={a.key}
              accessibilityRole="button"
              onPress={() => {
                haptics.select();
                onClose();
                a.onPress();
              }}
              scaleTo={0.985}
              style={styles.row}
              pressedStyle={{ backgroundColor: colors.surface }}
            >
              <AppIcon
                name={a.icon}
                size={22}
                color={a.destructive ? colors.negative : colors.textSecondary}
              />
              <Text style={[typography.body, styles.label, { color: tint }]}>{a.label}</Text>
            </PressScale>
          );
        })}
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  subtitle: { marginTop: -8, marginBottom: 8, paddingHorizontal: 4 },
  list: { paddingBottom: 8 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    minHeight: 52,
    paddingHorizontal: 12,
    borderRadius: 14,
  },
  label: { fontWeight: "500" },
});

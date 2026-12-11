import { Children, isValidElement, cloneElement, type ReactElement, type ReactNode } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { Text } from "@/components/Text";
import { useTheme } from "@/theme";

interface ListGroupProps {
  /** Optional sentence-case caption above the group. */
  title?: string;
  /** Optional one-line note under the group. */
  footer?: string;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Sitting on a `surface` card: use `surfaceHigh` so the group still reads. */
  raised?: boolean;
}

/**
 * Inset grouped container: one rounded surface holding a stack of ListRows.
 * The last row's divider is hidden automatically (rows read `last`).
 */
export function ListGroup({ title, footer, children, style, raised }: ListGroupProps) {
  const { colors, typography } = useTheme();
  const items = Children.toArray(children).filter(isValidElement) as ReactElement<{
    last?: boolean;
  }>[];
  return (
    <View style={[styles.wrap, style]}>
      {title ? (
        <Text style={[typography.caption, styles.title, { color: colors.textSecondary }]}>
          {title}
        </Text>
      ) : null}
      <View style={[styles.group, { backgroundColor: raised ? colors.surfaceHigh : colors.surface }]}>
        {items.map((child, i) =>
          i === items.length - 1 ? cloneElement(child, { last: true }) : child
        )}
      </View>
      {footer ? (
        <Text style={[typography.footnote, styles.footer, { color: colors.textTertiary }]}>
          {footer}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  title: { paddingHorizontal: 16 },
  group: { borderRadius: 20, overflow: "hidden" },
  footer: { paddingHorizontal: 16 },
});

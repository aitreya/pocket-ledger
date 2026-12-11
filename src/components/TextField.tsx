import { useState } from "react";
import { StyleSheet, View, type StyleProp, type TextInputProps, type ViewStyle } from "react-native";
import { Text, TextInput } from "@/components/Text";
import { useTheme } from "@/theme";

interface TextFieldProps extends Omit<TextInputProps, "style"> {
  /** Sentence-case label above the field. */
  label?: string;
  /** One-line hint under the field; replaced by `error` when set. */
  hint?: string;
  error?: string | null;
  /** Evenly spaced digits, for amounts or codes. */
  numeric?: boolean;
  style?: StyleProp<ViewStyle>;
  /** Trailing element inside the field (icon button, unit). */
  trailing?: React.ReactNode;
  ref?: React.Ref<TextInput>;
}

/**
 * The shared text input. A filled `surfaceHigh` well with no outline at rest;
 * an accent ring when focused and a `negative` ring with a message on error.
 */
export function TextField({
  label,
  hint,
  error,
  numeric,
  style,
  trailing,
  onFocus,
  onBlur,
  editable = true,
  ref,
  ...input
}: TextFieldProps) {
  const { colors, typography } = useTheme();
  const [focused, setFocused] = useState(false);
  const ring = error ? colors.negative : focused ? colors.accent : "transparent";

  return (
    <View style={[styles.wrap, style]}>
      {label ? (
        <Text style={[typography.footnote, styles.label, { color: colors.textSecondary }]}>
          {label}
        </Text>
      ) : null}
      <View
        style={[
          styles.well,
          { backgroundColor: colors.surfaceHigh, borderColor: ring },
          !editable && styles.disabled,
        ]}
      >
        <TextInput
          ref={ref}
          editable={editable}
          placeholderTextColor={colors.textTertiary}
          selectionColor={colors.accent}
          cursorColor={colors.accent}
          accessibilityLabel={input.accessibilityLabel ?? label}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          style={[
            typography.body,
            styles.input,
            numeric && { fontVariant: ["tabular-nums"] },
            input.multiline && styles.multiline,
            { color: colors.text },
          ]}
          {...input}
        />
        {trailing}
      </View>
      {error || hint ? (
        <Text
          style={[
            typography.footnote,
            styles.label,
            { color: error ? colors.negative : colors.textTertiary },
          ]}
        >
          {error || hint}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  label: { paddingHorizontal: 4 },
  well: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1.5,
    paddingHorizontal: 14,
    gap: 8,
  },
  input: { flex: 1, paddingVertical: 12 },
  multiline: { minHeight: 88, textAlignVertical: "top" },
  disabled: { opacity: 0.5 },
});

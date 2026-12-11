import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { TextInput } from "@/components/Text";
import { useMetaStore } from "@/store/metaStore";
import { useTheme } from "@/theme";
import { Chip } from "./Chip";

interface TagInputProps {
  /** Selected tag names. */
  value: string[];
  onChange: (names: string[]) => void;
  /** No filled box: sits inline in a ListRow, aligned with the other rows. */
  bare?: boolean;
}

/** Autocomplete multi-select; Enter or "Create" adds a new tag (deduped). */
export function TagInput({ value, onChange, bare }: TagInputProps) {
  const { colors, radius, typography } = useTheme();
  const tags = useMetaStore((s) => s.tags);
  const [query, setQuery] = useState("");

  const q = query.trim();
  const lowerSelected = value.map((v) => v.toLowerCase());
  const suggestions = q
    ? tags
        .filter(
          (t) =>
            t.name.toLowerCase().includes(q.toLowerCase()) &&
            !lowerSelected.includes(t.name.toLowerCase())
        )
        .slice(0, 6)
    : [];
  const canCreate =
    q.length > 0 &&
    !tags.some((t) => t.name.toLowerCase() === q.toLowerCase()) &&
    !lowerSelected.includes(q.toLowerCase());

  const add = (name: string) => {
    const n = name.trim();
    setQuery("");
    if (!n || lowerSelected.includes(n.toLowerCase())) return;
    onChange([...value, n]);
  };
  const remove = (name: string) => onChange(value.filter((v) => v !== name));

  return (
    <View style={styles.wrap}>
      <View
        style={[
          styles.inputWrap,
          bare
            ? styles.inputBare
            : { backgroundColor: colors.surfaceHigh, borderRadius: radius.input },
        ]}
      >
        {value.map((name) => (
          <Chip key={name} label={name} selected onRemove={() => remove(name)} />
        ))}
        <TextInput
          value={query}
          onChangeText={setQuery}
          onSubmitEditing={() => add(query)}
          onKeyPress={(e) => {
            if (
              e.nativeEvent.key === "Backspace" &&
              query === "" &&
              value.length > 0
            ) {
              remove(value[value.length - 1]);
            }
          }}
          placeholder={value.length ? "Add tag…" : "Type to add tags…"}
          placeholderTextColor={bare ? colors.textTertiary : colors.textSecondary}
          cursorColor={colors.accent}
          selectionColor={colors.accent}
          style={[styles.input, bare && [typography.body, styles.inputBareText], { color: colors.text }]}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="done"
          blurOnSubmit={false}
        />
      </View>
      {suggestions.length > 0 || canCreate ? (
        <View style={styles.suggestions}>
          {suggestions.map((s) => (
            <Chip key={s.id} label={s.name} onPress={() => add(s.name)} />
          ))}
          {canCreate ? (
            <Chip label={`Create “${q}”`} onPress={() => add(q)} />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  inputWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 8,
    minHeight: 48,
  },
  inputBare: { paddingHorizontal: 0, paddingVertical: 0, minHeight: 0 },
  input: { flex: 1, minWidth: 120, fontSize: 15, paddingVertical: 4 },
  inputBareText: { paddingVertical: 0, paddingHorizontal: 0 },
  suggestions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
});

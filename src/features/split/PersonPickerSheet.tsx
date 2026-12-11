import { AppIcon } from "@/components/AppIcon";
import { PressScale } from "@/components/PressScale";
import { useCallback, useEffect, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { Text, TextInput } from "@/components/Text";
import { BottomSheet, Button } from "@/components";
import { findOrCreatePerson, listPeople } from "@/dao/people";
import { radius, useTheme } from "@/theme";
import type { Person } from "@/types";

interface PersonPickerSheetProps {
  visible: boolean;
  onClose: () => void;
  /** Person ids already in the split — shown checked, tap to remove. */
  selectedIds: string[];
  onToggle: (person: Person) => void;
}

/**
 * Multi-select people picker with inline create, so adding someone to a split
 * never requires a detour to a management screen — type a new name and the
 * "Add" row appears.
 */
export function PersonPickerSheet({
  visible,
  onClose,
  selectedIds,
  onToggle,
}: PersonPickerSheetProps) {
  const { colors } = useTheme();
  const [people, setPeople] = useState<Person[]>([]);
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => setPeople(await listPeople()), []);

  useEffect(() => {
    if (visible) {
      setQuery("");
      load();
    }
  }, [visible, load]);

  const trimmed = query.trim();
  const filtered = trimmed
    ? people.filter((p) => p.name.toLowerCase().includes(trimmed.toLowerCase()))
    : people;
  // Only offer to create when nothing already carries that exact name.
  const canCreate =
    trimmed.length > 0 &&
    !people.some((p) => p.name.toLowerCase() === trimmed.toLowerCase());

  const create = async () => {
    if (!canCreate || busy) return;
    setBusy(true);
    try {
      const person = await findOrCreatePerson(trimmed);
      await load();
      setQuery("");
      onToggle(person);
    } finally {
      setBusy(false);
    }
  };

  return (
    <BottomSheet visible={visible} onClose={onClose} title="Split with">
      <View style={styles.body}>
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search or add a name"
          placeholderTextColor={colors.textSecondary}
          autoCorrect={false}
          style={[
            styles.input,
            { color: colors.text, backgroundColor: colors.surfaceHigh },
          ]}
        />

        {canCreate ? (
          <PressScale
            accessibilityRole="button"
            accessibilityLabel={`Add ${trimmed}`}
            onPress={create}
            disabled={busy}
            style={({ pressed }) => [
              styles.row,
              styles.createRow,
              { borderColor: colors.separator },
              pressed ? { backgroundColor: colors.surfaceHigh } : null,
            ]}
          >
            <AppIcon name="person-add-outline" size={20} color={colors.accent} />
            <Text style={[styles.name, { color: colors.accent }]} numberOfLines={1}>
              Add “{trimmed}”
            </Text>
          </PressScale>
        ) : null}

        <ScrollView style={styles.list} keyboardShouldPersistTaps="handled">
          {filtered.length === 0 && !canCreate ? (
            <Text style={[styles.empty, { color: colors.textSecondary }]}>
              No people yet. Type a name above to add your first one.
            </Text>
          ) : null}
          {filtered.map((p) => {
            const selected = selectedIds.includes(p.id);
            return (
              <PressScale
                key={p.id}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: selected }}
                onPress={() => onToggle(p)}
                style={({ pressed }) => [
                  styles.row,
                  { borderBottomColor: colors.separator },
                  pressed ? { backgroundColor: colors.surfaceHigh } : null,
                ]}
              >
                <AppIcon
                  name={selected ? "checkmark-circle" : "ellipse-outline"}
                  size={22}
                  color={selected ? colors.accent : colors.textSecondary}
                />
                <Text style={[styles.name, { color: colors.text }]} numberOfLines={1}>
                  {p.name}
                </Text>
              </PressScale>
            );
          })}
        </ScrollView>

        <Button label="Done" onPress={onClose} fullWidth />
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: 10, paddingBottom: 8 },
  input: {
    borderRadius: radius.input,
    paddingHorizontal: 12,
    paddingVertical: 12,
    fontSize: 16,
  },
  list: { maxHeight: 300 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 14,
    paddingHorizontal: 4,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  createRow: {
    borderBottomWidth: 0,
    borderWidth: 1,
    borderRadius: radius.input,
    paddingHorizontal: 12,
    borderStyle: "dashed",
  },
  name: { flex: 1, fontSize: 16, fontWeight: "500" },
  empty: { fontSize: 14, lineHeight: 20, paddingVertical: 12, textAlign: "center" },
});

import { AppIcon } from "@/components/AppIcon";
import { useCallback, useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Switch } from "@/components/Switch";
import { Text, TextInput } from "@/components/Text";
import { Button, ListRow, Screen } from "@/components";
import {
  addAllowEntry,
  listAllowlist,
  removeAllowEntry,
  setAllowEnabled,
} from "@/dao/senderAllowlist";
import { looksLikeEmail } from "@/ingestion/ruleFromExample";
import { useTheme } from "@/theme";
import type { SenderAllowEntry } from "@/types";

export default function SenderAllowlistScreen() {
  const { colors, radius } = useTheme();
  const [entries, setEntries] = useState<SenderAllowEntry[]>([]);
  const [pattern, setPattern] = useState("");
  const [label, setLabel] = useState("");

  const load = useCallback(async () => setEntries(await listAllowlist()), []);
  useEffect(() => {
    load();
  }, [load]);

  const add = async () => {
    if (!pattern.trim()) return;
    // An address is an email sender (matched whole); anything else is an SMS header.
    await addAllowEntry(pattern, label, looksLikeEmail(pattern) ? "EMAIL" : "SMS");
    setPattern("");
    setLabel("");
    await load();
  };

  return (
    <Screen edges={[]}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={[styles.hint, { color: colors.textSecondary }]}>
          Messages are only read from these senders. Use{" "}
          <Text style={{ fontWeight: "700" }}>*</Text> as a wildcard (e.g.
          *HDFCBK). Email senders are full addresses (e.g.
          alerts@hdfcbank.bank.in). The keyword filter still applies on top.
        </Text>

        <View
          style={[styles.addBox, { borderColor: colors.separator, borderRadius: radius.card }]}
        >
          <TextInput
            value={pattern}
            onChangeText={setPattern}
            placeholder="*HDFCBK or alerts@bank.in"
            placeholderTextColor={colors.textSecondary}
            autoCapitalize="none"
            autoCorrect={false}
            style={[styles.input, { color: colors.text, backgroundColor: colors.surfaceHigh, borderRadius: radius.input }]}
          />
          <TextInput
            value={label}
            onChangeText={setLabel}
            placeholder="Label (optional)"
            placeholderTextColor={colors.textSecondary}
            style={[styles.input, { color: colors.text, backgroundColor: colors.surfaceHigh, borderRadius: radius.input }]}
          />
          <Button label="Add pattern" icon="add" onPress={add} disabled={!pattern.trim()} />
        </View>

        {entries.map((e) => (
          <ListRow
            key={e.id}
            title={e.pattern}
            subtitle={[e.channel === "EMAIL" ? "Email" : "SMS", e.label].filter(Boolean).join(" · ")}
            standalone
            trailing={
              <View style={styles.rowTrailing}>
                <Switch
                  value={e.enabled}
                  onValueChange={async (v) => {
                    await setAllowEnabled(e.id, v);
                    await load();
                  }}
                  trackColor={{ false: colors.surfaceHigh, true: colors.accent }}
                  thumbColor={colors.surface}
                />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Remove ${e.pattern}`}
                  hitSlop={8}
                  onPress={async () => {
                    await removeAllowEntry(e.id);
                    await load();
                  }}
                >
                  <AppIcon name="close" size={20} color={colors.textSecondary} />
                </Pressable>
              </View>
            }
          />
        ))}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 10 },
  hint: { fontSize: 13, lineHeight: 18 },
  addBox: { borderWidth: 1, padding: 12, gap: 10, marginBottom: 4 },
  input: { paddingHorizontal: 12, paddingVertical: 10, fontSize: 15 },
  rowTrailing: { flexDirection: "row", alignItems: "center", gap: 12 },
});

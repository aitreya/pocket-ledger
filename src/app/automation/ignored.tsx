import { useCallback, useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Text } from "@/components/Text";
import { EmptyState, Screen, useToast } from "@/components";
import { getByStatus } from "@/dao/rawMessages";
import { forceParse } from "@/ingestion/queue";
import { useReviewStore } from "@/store/reviewStore";
import { useTheme } from "@/theme";
import type { RawMessage } from "@/types";

export default function IgnoredScreen() {
  const { colors } = useTheme();
  const toast = useToast();
  const refreshReview = useReviewStore((s) => s.refresh);
  const [items, setItems] = useState<RawMessage[]>([]);

  const load = useCallback(async () => {
    setItems(await getByStatus("IGNORED", 200));
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const force = async (id: string) => {
    await forceParse(id);
    await refreshReview();
    setItems((prev) => prev.filter((m) => m.id !== id));
    toast({ message: "Sent to review", type: "success" });
  };

  if (items.length === 0) {
    return (
      <Screen edges={[]}>
        <EmptyState emoji="🚫" title="Nothing ignored" subtitle="Messages the pre-filter skipped will appear here." />
      </Screen>
    );
  }

  return (
    <Screen edges={[]}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={[styles.hint, { color: colors.textSecondary }]}>
          Texts the pre-filter skipped. Tap “Force” to run one through parsing
          anyway.
        </Text>
        {items.map((m) => (
          <View
            key={m.id}
            style={[styles.row, { backgroundColor: colors.surface, borderColor: colors.separator }]}
          >
            <View style={styles.rowText}>
              <Text style={[styles.sender, { color: colors.text }]} numberOfLines={1}>
                {m.sender}
              </Text>
              <Text style={[styles.body, { color: colors.textSecondary }]} numberOfLines={2}>
                {m.body}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Force parse"
              hitSlop={8}
              onPress={() => force(m.id)}
            >
              <Text style={[styles.force, { color: colors.accent }]}>Force ›</Text>
            </Pressable>
          </View>
        ))}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 8 },
  hint: { fontSize: 13, lineHeight: 18 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 14,
    borderWidth: 1,
    borderRadius: 12,
  },
  rowText: { flex: 1 },
  sender: { fontSize: 14, fontWeight: "600" },
  body: { fontSize: 13, fontWeight: "500", marginTop: 2, lineHeight: 18 },
  force: { fontSize: 14, fontWeight: "700" },
});

import { AppIcon } from "@/components/AppIcon";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { Text, TextInput } from "@/components/Text";
import {
  CategoryIcon,
  Chip,
  EmptyState,
  FAB,
  FAB_CLEARANCE,
  ListGroup,
  ListRow,
  Screen,
} from "@/components";
import { listRoutes } from "@/dao/merchantRoutes";
import { AddRuleSheet } from "@/features/merchant-map/AddRuleSheet";
import { RouteEditSheet } from "@/features/merchant-map/RouteEditSheet";
import { useMetaStore } from "@/store/metaStore";
import { tabularNums, typography, useTheme } from "@/theme";
import type { MerchantRoute } from "@/types";

type Tab = "All" | "UPI" | "Card" | "People";
const TABS: Tab[] = ["All", "UPI", "Card", "People"];

export default function MerchantMapScreen() {
  const { colors } = useTheme();
  const categories = useMetaStore((s) => s.categories);
  const tags = useMetaStore((s) => s.tags);
  const tagsById = useMemo(() => new Map(tags.map((t) => [t.id, t.name])), [tags]);

  const [routes, setRoutes] = useState<MerchantRoute[]>([]);
  const [tab, setTab] = useState<Tab>("All");
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<MerchantRoute | null>(null);
  const [adding, setAdding] = useState(false);

  const load = useCallback(async () => setRoutes(await listRoutes()), []);
  useEffect(() => {
    load();
  }, [load]);

  const catName = (id: string | null) =>
    categories.find((c) => c.id === id)?.name ?? "Uncategorized";
  const catColor = (id: string | null) =>
    categories.find((c) => c.id === id)?.color ?? null;
  const catIcon = (id: string | null) =>
    categories.find((c) => c.id === id)?.icon ?? null;

  const q = query.trim().toLowerCase();
  const visible = routes.filter((r) => {
    if (tab === "UPI" && !r.upiId) return false;
    if (tab === "Card" && r.upiId) return false;
    if (tab === "People" && r.upiClass !== "PERSONAL") return false;
    if (!q) return true;
    return (
      r.pattern.toLowerCase().includes(q) ||
      (r.displayName ?? "").toLowerCase().includes(q) ||
      (r.upiId ?? "").toLowerCase().includes(q)
    );
  });

  const people = visible.filter((r) => r.upiClass === "PERSONAL");
  const learned = visible.filter(
    (r) => r.source === "LEARNED" && r.upiClass !== "PERSONAL"
  );
  const seed = visible.filter(
    (r) => r.source === "SEED" && r.upiClass !== "PERSONAL"
  );

  const renderRow = (r: MerchantRoute) => {
    const isPerson = r.upiClass === "PERSONAL";
    const title =
      r.displayName ?? (isPerson ? "Name this person" : r.upiId ?? r.pattern);
    const showVpa = r.upiId && r.upiId !== title;
    const tagNames = r.tagIds
      .map((id) => tagsById.get(id))
      .filter((n): n is string => !!n);
    const meta = [
      catName(r.categoryId),
      ...tagNames.map((t) => `#${t}`),
      r.hitCount > 0 ? `${r.hitCount} use${r.hitCount === 1 ? "" : "s"}` : null,
      r.enabled ? null : "Off",
    ]
      .filter(Boolean)
      .join(" · ");
    return (
      <ListRow key={r.id} onPress={() => setEditing(r)}>
        <View style={{ opacity: r.enabled ? 1 : 0.5 }}>
          <CategoryIcon color={catColor(r.categoryId)} icon={catIcon(r.categoryId)} size={36} />
        </View>
        <View style={[styles.rowText, { opacity: r.enabled ? 1 : 0.5 }]}>
          <Text style={[typography.bodyStrong, { color: colors.text }]} numberOfLines={1}>
            {title}
          </Text>
          {showVpa ? (
            <Text style={[typography.footnote, tabularNums, { color: colors.textTertiary }]} numberOfLines={1}>
              {r.upiId}
            </Text>
          ) : null}
          <Text style={[typography.footnote, { color: colors.textSecondary }]} numberOfLines={1}>
            {meta}
          </Text>
        </View>
        <AppIcon name="CaretRight" size={16} color={colors.textTertiary} />
      </ListRow>
    );
  };

  const section = (label: string, rows: MerchantRoute[]) =>
    rows.length ? (
      <ListGroup key={label} title={`${label} · ${rows.length}`}>
        {rows.map(renderRow)}
      </ListGroup>
    ) : null;

  const empty = visible.length === 0;

  return (
    <Screen edges={[]}>
      <View style={styles.controls}>
        <View style={[styles.search, { backgroundColor: colors.surface }]}>
          <AppIcon name="MagnifyingGlass" size={18} color={colors.textTertiary} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search merchants"
            placeholderTextColor={colors.textTertiary}
            cursorColor={colors.accent}
            selectionColor={colors.accent}
            style={[styles.searchInput, { color: colors.text }]}
            autoCapitalize="none"
            autoCorrect={false}
          />
        </View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.tabs}
        >
          {TABS.map((t) => (
            <Chip key={t} label={t} selected={tab === t} onPress={() => setTab(t)} />
          ))}
        </ScrollView>
      </View>

      {empty ? (
        <EmptyState
          emoji="🧭"
          title={q ? "No matches" : "No rules yet"}
          subtitle={
            q
              ? "Try a different search."
              : "Confirm a few transactions and turn on “Remember this merchant” to teach the app."
          }
        />
      ) : (
        <ScrollView contentContainerStyle={styles.content}>
          {section("Learned", learned)}
          {section("People", people)}
          {section("Built in", seed)}
        </ScrollView>
      )}

      <FAB onPress={() => setAdding(true)} accessibilityLabel="Add rule" />

      <RouteEditSheet route={editing} onClose={() => setEditing(null)} onSaved={load} />
      <AddRuleSheet visible={adding} onClose={() => setAdding(false)} onSaved={load} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  controls: { paddingHorizontal: 16, paddingTop: 12, gap: 10 },
  search: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: 999,
    paddingHorizontal: 16,
    height: 48,
  },
  searchInput: { flex: 1, ...typography.body, paddingVertical: 0 },
  tabs: { flexDirection: "row", gap: 8, paddingRight: 16 },
  content: { padding: 16, gap: 28, paddingBottom: FAB_CLEARANCE },
  rowText: { flex: 1, gap: 2 },
});

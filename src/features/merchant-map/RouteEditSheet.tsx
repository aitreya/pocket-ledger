import { useEffect, useMemo, useState } from "react";
import { Alert, StyleSheet, View } from "react-native";
import { Switch } from "@/components/Switch";
import { Text, TextInput } from "@/components/Text";
import {
  BottomSheet,
  Button,
  CategoryPickerSheet,
  FieldRow,
  SegmentedControl,
  TagInput,
} from "@/components";
import { deleteRoute, updateRoute } from "@/dao/merchantRoutes";
import { findOrCreateTag } from "@/dao/tags";
import { formatWhen } from "@/lib/date";
import { testRoutePattern } from "@/ingestion/routeMatch";
import { useMetaStore } from "@/store/metaStore";
import { useTheme } from "@/theme";
import type { MerchantRoute, RouteMatchType } from "@/types";

interface RouteEditSheetProps {
  route: MerchantRoute | null;
  onClose: () => void;
  onSaved: () => void;
}

/**
 * Per-rule editor: category, tags, match type/pattern, display label, enabled,
 * an inline live tester, and delete-with-impact-note. SEED rules keep their
 * pattern/type read-only and can be disabled but not deleted (they return on
 * reinstall — toggling enabled=0 is the "delete" for a seed).
 */
export function RouteEditSheet({ route, onClose, onSaved }: RouteEditSheetProps) {
  const { colors } = useTheme();
  const categories = useMetaStore((s) => s.categories);
  const tags = useMetaStore((s) => s.tags);
  const reloadTags = useMetaStore((s) => s.reloadTags);
  const tagsById = useMemo(() => new Map(tags.map((t) => [t.id, t.name])), [tags]);

  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [tagNames, setTagNames] = useState<string[]>([]);
  const [matchType, setMatchType] = useState<RouteMatchType>("CONTAINS");
  const [pattern, setPattern] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [enabled, setEnabled] = useState(true);
  const [sample, setSample] = useState("");
  const [catSheet, setCatSheet] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!route) return;
    setCategoryId(route.categoryId);
    setTagNames(route.tagIds.map((id) => tagsById.get(id)).filter((n): n is string => !!n));
    setMatchType(route.matchType);
    setPattern(route.pattern);
    setDisplayName(route.displayName ?? "");
    setEnabled(route.enabled);
    setSample("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route?.id]);

  if (!route) return null;

  const isSeed = route.source === "SEED";
  const isUpi = !!route.upiId;
  const patternLocked = isSeed || isUpi; // UPI pattern is the VPA key; don't rewrite it
  const category = categories.find((c) => c.id === categoryId) ?? null;
  const verdict = testRoutePattern(matchType, pattern, sample);
  const verdictCat = verdict.matches ? category?.name ?? "Uncategorized" : null;

  const save = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const tagIds: string[] = [];
      for (const n of tagNames) tagIds.push((await findOrCreateTag(n)).id);
      await reloadTags();
      await updateRoute(route.id, {
        categoryId,
        tagIds,
        matchType: patternLocked ? undefined : matchType,
        pattern: patternLocked ? undefined : pattern.trim().toUpperCase(),
        displayName: displayName.trim() || null,
        enabled,
      });
      onSaved();
      onClose();
    } finally {
      setBusy(false);
    }
  };

  const confirmDelete = () => {
    Alert.alert(
      `Delete rule "${route.displayName ?? route.pattern}"?`,
      route.hitCount > 0
        ? `${route.hitCount} past transaction${route.hitCount === 1 ? "" : "s"} used this rule. They won't change.`
        : "Routes apply to future transactions only.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            await deleteRoute(route.id);
            onSaved();
            onClose();
          },
        },
      ]
    );
  };

  return (
    <BottomSheet visible={!!route} onClose={onClose} title={route.upiId ?? route.pattern}>
      <View style={styles.body}>
        <View style={styles.provenance}>
          <Text style={[styles.provText, { color: colors.textSecondary }]}>
            {isSeed ? "Built in" : "Learned"}
            {route.hitCount > 0
              ? ` · used ${route.hitCount} time${route.hitCount === 1 ? "" : "s"}`
              : ""}
            {route.lastSeen ? ` · last seen ${formatWhen(route.lastSeen)}` : ""}
          </Text>
        </View>

        <FieldRow
          label="Category"
          value={category?.name ?? "Pick a category"}
          leadingColor={category?.color}
          muted={!category}
          onPress={() => setCatSheet(true)}
        />

        <View style={styles.block}>
          <Text style={[styles.label, { color: colors.textSecondary }]}>Tags</Text>
          <TagInput value={tagNames} onChange={setTagNames} />
        </View>

        {!isUpi ? (
          <SegmentedControl<RouteMatchType>
            segments={[
              { label: "Contains", value: "CONTAINS" },
              { label: "Exact", value: "EXACT" },
              { label: "Regex", value: "REGEX" },
            ]}
            value={matchType}
            onChange={patternLocked ? () => {} : setMatchType}
          />
        ) : null}

        <View style={styles.block}>
          <Text style={[styles.label, { color: colors.textSecondary }]}>
            {isUpi ? "UPI ID" : "Pattern"}
          </Text>
          <TextInput
            value={pattern}
            onChangeText={setPattern}
            editable={!patternLocked}
            autoCapitalize="characters"
            autoCorrect={false}
            style={[
              styles.input,
              {
                color: patternLocked ? colors.textSecondary : colors.text,
                backgroundColor: colors.surfaceHigh,
              },
            ]}
          />
          {patternLocked ? (
            <Text style={[styles.hint, { color: colors.textSecondary }]}>
              {isSeed ? "Built-in rules can't be edited. Turn this one off instead." : "UPI key is fixed."}
            </Text>
          ) : null}
        </View>

        <View style={styles.block}>
          <Text style={[styles.label, { color: colors.textSecondary }]}>Display name</Text>
          <TextInput
            value={displayName}
            onChangeText={setDisplayName}
            placeholder="e.g. Swiggy, Rahul"
            placeholderTextColor={colors.textSecondary}
            style={[styles.input, { color: colors.text, backgroundColor: colors.surfaceHigh }]}
          />
        </View>

        <View style={styles.toggleRow}>
          <Text style={[styles.label, { color: colors.text }]}>Enabled</Text>
          <Switch
            value={enabled}
            onValueChange={setEnabled}
            trackColor={{ false: colors.surfaceHigh, true: colors.accent }}
            thumbColor={colors.surface}
          />
        </View>

        <View style={[styles.tester, { borderColor: colors.separator }]}>
          <Text style={[styles.label, { color: colors.textSecondary }]}>🧪 Test a merchant</Text>
          <TextInput
            value={sample}
            onChangeText={setSample}
            placeholder="SWIGGY ORDER 12345"
            placeholderTextColor={colors.textSecondary}
            autoCapitalize="characters"
            style={[styles.input, { color: colors.text, backgroundColor: colors.surfaceHigh }]}
          />
          {sample.trim() ? (
            <Text
              accessibilityLiveRegion="polite"
              style={[
                styles.verdict,
                { color: verdict.error ? colors.caution : verdict.matches ? colors.positive : colors.textSecondary },
              ]}
            >
              {verdict.error
                ? `⚠ ${verdict.error}`
                : verdict.matches
                  ? `✓ Would match → ${verdictCat}`
                  : "✗ Wouldn't match"}
            </Text>
          ) : null}
        </View>

        <Button label="Save changes" onPress={save} loading={busy} />
        {!isSeed ? (
          <Button label="Delete rule" variant="ghost" onPress={confirmDelete} />
        ) : null}
      </View>

      <CategoryPickerSheet
        visible={catSheet}
        onClose={() => setCatSheet(false)}
        selectedId={categoryId}
        onSelect={setCategoryId}
        firstOption={{ label: "No category" }}
        allowCreate
      />
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: 14, paddingBottom: 8 },
  provenance: { flexDirection: "row", alignItems: "center", gap: 8 },
  provText: { fontSize: 12, fontWeight: "500", flexShrink: 1 },
  block: { gap: 8 },
  label: { fontSize: 13, fontWeight: "600" },
  input: { borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15 },
  hint: { fontSize: 12, fontWeight: "500" },
  toggleRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  tester: { borderWidth: 1, borderRadius: 12, padding: 12, gap: 8 },
  verdict: { fontSize: 13, fontWeight: "600" },
});

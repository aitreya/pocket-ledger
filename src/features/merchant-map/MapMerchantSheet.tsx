import { useEffect, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Text, TextInput } from "@/components/Text";
import { AppIcon } from "@/components/AppIcon";
import {
  BottomSheet,
  Button,
  CategoryPickerSheet,
  FieldRow,
  TagInput,
  useToast,
} from "@/components";
import { upsertMerchantRoute, upsertUpiRoute } from "@/dao/merchantRoutes";
import { findOrCreateTag } from "@/dao/tags";
import { isAggregatorVpa } from "@/ingestion/upiClassifier";
import { prettyMerchant } from "@/lib/merchant";
import { useMetaStore } from "@/store/metaStore";
import { useTheme } from "@/theme";
import type { UpiClass } from "@/types";

/** Everything MapMerchantSheet needs, derived by the caller from a tx or merchant. */
export interface MapTarget {
  title: string;
  upiId: string | null;
  upiClass: UpiClass | null;
  merchantNorm: string | null;
  categoryId: string | null;
  tagNames: string[];
}

interface MapMerchantSheetProps {
  target: MapTarget | null;
  onClose: () => void;
  onSaved?: () => void;
}

/**
 * Retroactive "Map this merchant" from a committed transaction (or a batch
 * suggestion). Upserts a route so the upsert both fixes the mapping and prevents
 * the repeat. For a personal VPA, the scope selector becomes a name field.
 */
export function MapMerchantSheet({ target, onClose, onSaved }: MapMerchantSheetProps) {
  const { colors } = useTheme();
  const toast = useToast();
  const categories = useMetaStore((s) => s.categories);
  const reloadTags = useMetaStore((s) => s.reloadTags);

  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [tagNames, setTagNames] = useState<string[]>([]);
  const [scope, setScope] = useState<"UPI" | "MERCHANT">("MERCHANT");
  const [personName, setPersonName] = useState("");
  const [catSheet, setCatSheet] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!target) return;
    setCategoryId(target.categoryId);
    setTagNames(target.tagNames);
    const upiUsable = !!target.upiId && !isAggregatorVpa(target.upiId);
    setScope(upiUsable ? "UPI" : "MERCHANT");
    setPersonName("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target?.title]);

  if (!target) return null;

  const category = categories.find((c) => c.id === categoryId) ?? null;
  const isPersonal = target.upiClass === "PERSONAL";
  const canLearnUpi = !!target.upiId && !isAggregatorVpa(target.upiId);
  const canSave =
    !!(scope === "UPI" ? target.upiId : target.merchantNorm) &&
    (!!categoryId || (isPersonal && personName.trim().length > 0));

  const save = async () => {
    if (!canSave || busy) return;
    setBusy(true);
    try {
      const tagIds: string[] = [];
      for (const n of tagNames) tagIds.push((await findOrCreateTag(n)).id);
      await reloadTags();

      let label: string | null;
      if (scope === "UPI" && target.upiId) {
        label = isPersonal
          ? personName.trim() || null
          : prettyMerchant(target.upiId.split("@")[0]);
        await upsertUpiRoute({
          upiId: target.upiId,
          categoryId,
          tagIds,
          displayName: label,
          upiClass: target.upiClass,
        });
      } else if (target.merchantNorm) {
        label = prettyMerchant(target.merchantNorm);
        await upsertMerchantRoute({
          pattern: target.merchantNorm,
          categoryId,
          tagIds,
          displayName: label,
        });
      } else {
        label = null;
      }
      toast({ message: `Saved · ${label ?? "rule"}`, type: "success" });
      onSaved?.();
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <BottomSheet visible={!!target} onClose={onClose} title="Map this merchant">
      <View style={styles.body}>
        <Text style={[styles.target, { color: colors.textSecondary }]} numberOfLines={1}>
          {target.title}
        </Text>

        <Text style={[styles.label, { color: colors.textSecondary }]}>
          Always categorize as
        </Text>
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

        {isPersonal && target.upiId ? (
          <View style={styles.block}>
            <Text style={[styles.label, { color: colors.textSecondary }]}>
              Who is {target.upiId}?
            </Text>
            <TextInput
              value={personName}
              onChangeText={setPersonName}
              placeholder="Name (optional)"
              placeholderTextColor={colors.textSecondary}
              style={[styles.input, { color: colors.text, backgroundColor: colors.surfaceHigh }]}
            />
          </View>
        ) : (
          <View style={styles.block}>
            <Text style={[styles.label, { color: colors.textSecondary }]}>Apply to</Text>
            {canLearnUpi ? (
              <ScopeOption
                label="Just this UPI ID"
                hint={target.upiId ?? undefined}
                selected={scope === "UPI"}
                onPress={() => setScope("UPI")}
              />
            ) : null}
            {target.merchantNorm ? (
              <ScopeOption
                label={`All "${target.merchantNorm}" merchants`}
                selected={scope === "MERCHANT"}
                onPress={() => setScope("MERCHANT")}
              />
            ) : null}
            {target.upiId && !canLearnUpi ? (
              <Text style={[styles.scopeHint, { color: colors.textSecondary }]}>
                That UPI ID looks like a QR or gateway code, so it’s saved by merchant name.
              </Text>
            ) : null}
          </View>
        )}

        <Button label="Save rule" onPress={save} loading={busy} disabled={!canSave} />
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

function ScopeOption({
  label,
  hint,
  selected,
  onPress,
}: {
  label: string;
  hint?: string;
  selected: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={styles.scopeRow}
    >
      <AppIcon
        name={selected ? "radio-button-on" : "radio-button-off"}
        size={18}
        color={selected ? colors.accent : colors.textSecondary}
      />
      <View style={styles.scopeText}>
        <Text style={[styles.scopeLabel, { color: colors.text }]}>{label}</Text>
        {hint ? (
          <Text style={[styles.scopeHint, { color: colors.textSecondary }]} numberOfLines={1}>
            {hint}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  body: { gap: 12, paddingBottom: 8 },
  target: { fontSize: 13, fontWeight: "600" },
  label: { fontSize: 13, fontWeight: "600" },
  block: { gap: 8 },
  input: { borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15 },
  scopeRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 4 },
  scopeText: { flex: 1 },
  scopeLabel: { fontSize: 14, fontWeight: "500" },
  scopeHint: { fontSize: 12, fontWeight: "500", fontVariant: ["tabular-nums"] },
});

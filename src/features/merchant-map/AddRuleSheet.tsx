import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { Text, TextInput } from "@/components/Text";
import {
  BottomSheet,
  Button,
  CategoryPickerSheet,
  FieldRow,
  SegmentedControl,
  TagInput,
} from "@/components";
import { upsertMerchantRoute, upsertUpiRoute } from "@/dao/merchantRoutes";
import { findOrCreateTag } from "@/dao/tags";
import { classifyUpiId } from "@/ingestion/upiClassifier";
import { normalizeMerchantName } from "@/ingestion/rules/normalize";
import { prettyMerchant } from "@/lib/merchant";
import { useMetaStore } from "@/store/metaStore";
import { useTheme } from "@/theme";

interface AddRuleSheetProps {
  visible: boolean;
  onClose: () => void;
  onSaved: () => void;
}

type KeyKind = "UPI" | "MERCHANT";

/** Manual pre-emptive rule creation: key (UPI/merchant) → category + tags → save. */
export function AddRuleSheet({ visible, onClose, onSaved }: AddRuleSheetProps) {
  const { colors } = useTheme();
  const categories = useMetaStore((s) => s.categories);
  const reloadTags = useMetaStore((s) => s.reloadTags);

  const [kind, setKind] = useState<KeyKind>("UPI");
  const [value, setValue] = useState("");
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [tagNames, setTagNames] = useState<string[]>([]);
  const [catSheet, setCatSheet] = useState(false);
  const [busy, setBusy] = useState(false);

  const category = categories.find((c) => c.id === categoryId) ?? null;
  const trimmed = value.trim();
  const valid = kind === "UPI" ? trimmed.includes("@") : trimmed.length > 0;

  const reset = () => {
    setKind("UPI");
    setValue("");
    setCategoryId(null);
    setTagNames([]);
  };

  const save = async () => {
    if (!valid || busy) return;
    setBusy(true);
    try {
      const tagIds: string[] = [];
      for (const n of tagNames) tagIds.push((await findOrCreateTag(n)).id);
      await reloadTags();
      if (kind === "UPI") {
        const upiId = trimmed.toLowerCase();
        await upsertUpiRoute({
          upiId,
          categoryId,
          tagIds,
          displayName: prettyMerchant(upiId.split("@")[0]),
          upiClass: classifyUpiId(upiId),
        });
      } else {
        const pattern = normalizeMerchantName(trimmed) ?? trimmed.toUpperCase();
        await upsertMerchantRoute({
          pattern,
          categoryId,
          tagIds,
          displayName: prettyMerchant(pattern),
          matchType: "CONTAINS",
        });
      }
      onSaved();
      reset();
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <BottomSheet visible={visible} onClose={onClose} title="Add rule">
      <View style={styles.body}>
        <SegmentedControl<KeyKind>
          segments={[
            { label: "UPI ID", value: "UPI" },
            { label: "Merchant", value: "MERCHANT" },
          ]}
          value={kind}
          onChange={setKind}
        />
        <View style={styles.block}>
          <Text style={[styles.label, { color: colors.textSecondary }]}>
            {kind === "UPI" ? "UPI ID (VPA)" : "Merchant name"}
          </Text>
          <TextInput
            value={value}
            onChangeText={setValue}
            placeholder={kind === "UPI" ? "blinkit@icici" : "BLINKIT"}
            placeholderTextColor={colors.textSecondary}
            autoCapitalize={kind === "UPI" ? "none" : "characters"}
            autoCorrect={false}
            style={[styles.input, { color: colors.text, backgroundColor: colors.surfaceHigh }]}
          />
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
        <Button label="Save rule" onPress={save} loading={busy} disabled={!valid} />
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
  block: { gap: 8 },
  label: { fontSize: 13, fontWeight: "600" },
  input: { borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15 },
});

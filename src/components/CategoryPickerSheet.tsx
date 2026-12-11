import { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { AppIcon } from "@/components/AppIcon";
import { PressScale } from "@/components/PressScale";
import { Text } from "@/components/Text";
import { createCategory } from "@/dao/categories";
import { haptics } from "@/lib/haptics";
import { useMetaStore } from "@/store/metaStore";
import { useTheme } from "@/theme";
import { BottomSheet } from "./BottomSheet";
import { Button } from "./Button";
import { CategoryEditorFields, EMPTY_CATEGORY_DRAFT, type CategoryDraft } from "./CategoryEditorFields";
import { CategoryIcon } from "./CategoryIcon";

interface CategoryPickerSheetProps {
  visible: boolean;
  onClose: () => void;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  /** A leading tile that selects `null` (e.g. "No category" / "All categories"). */
  firstOption?: { label: string };
  allowCreate?: boolean;
}

const COLUMNS = 4;

/** Category picker: a 4-column grid of icon tiles, plus inline "New". */
export function CategoryPickerSheet({
  visible,
  onClose,
  selectedId,
  onSelect,
  firstOption,
  allowCreate = false,
}: CategoryPickerSheetProps) {
  const { colors } = useTheme();
  const categories = useMetaStore((s) => s.categories);
  const reloadCategories = useMetaStore((s) => s.reloadCategories);

  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState<CategoryDraft>(EMPTY_CATEGORY_DRAFT);
  const [busy, setBusy] = useState(false);

  const close = () => {
    setCreating(false);
    onClose();
  };

  const choose = (id: string | null) => {
    haptics.select();
    onSelect(id);
    close();
  };

  const submitCreate = async () => {
    const trimmed = draft.name.trim();
    if (!trimmed || busy) return;
    setBusy(true);
    try {
      const cat = await createCategory(trimmed, draft.color, draft.icon);
      await reloadCategories();
      haptics.confirm();
      setDraft(EMPTY_CATEGORY_DRAFT);
      onSelect(cat.id);
      close();
    } finally {
      setBusy(false);
    }
  };

  return (
    <BottomSheet visible={visible} onClose={close} title={creating ? "New category" : "Category"}>
      {creating ? (
        <View style={styles.create}>
          <CategoryEditorFields value={draft} onChange={setDraft} autoFocus />
          <Button
            label="Create category"
            onPress={submitCreate}
            loading={busy}
            disabled={!draft.name.trim()}
          />
          <Button label="Back" variant="plain" onPress={() => setCreating(false)} />
        </View>
      ) : (
        <ScrollView keyboardShouldPersistTaps="handled" style={styles.scroll}>
          <View style={styles.grid}>
            {firstOption ? (
              <Tile
                label={firstOption.label}
                selected={selectedId === null}
                onPress={() => choose(null)}
                leading={
                  <View style={[styles.plainIcon, { backgroundColor: colors.surface }]}>
                    <AppIcon name="Prohibit" size={22} color={colors.textSecondary} />
                  </View>
                }
              />
            ) : null}
            {categories.map((c) => (
              <Tile
                key={c.id}
                label={c.name}
                selected={selectedId === c.id}
                onPress={() => choose(c.id)}
                leading={<CategoryIcon color={c.color} icon={c.icon} size={48} />}
              />
            ))}
            {allowCreate ? (
              <Tile
                label="New"
                selected={false}
                onPress={() => setCreating(true)}
                leading={
                  <View
                    style={[styles.plainIcon, styles.dashed, { borderColor: colors.separator }]}
                  >
                    <AppIcon name="Plus" size={22} color={colors.accent} weight="bold" />
                  </View>
                }
              />
            ) : null}
          </View>
        </ScrollView>
      )}
    </BottomSheet>
  );
}

function Tile({
  label,
  leading,
  selected,
  onPress,
}: {
  label: string;
  leading: React.ReactNode;
  selected: boolean;
  onPress: () => void;
}) {
  const { colors, typography } = useTheme();
  return (
    <PressScale
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={label}
      onPress={onPress}
      scaleTo={0.94}
      style={[styles.tile, selected && { backgroundColor: colors.accentSoft }]}
    >
      {leading}
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.8}
        style={[
          typography.caption,
          styles.tileLabel,
          { color: selected ? colors.text : colors.textSecondary },
        ]}
      >
        {label}
      </Text>
      {selected ? (
        <View style={[styles.check, { backgroundColor: colors.accent }]}>
          <AppIcon name="Check" size={11} weight="bold" color={colors.onAccent} />
        </View>
      ) : null}
    </PressScale>
  );
}

const styles = StyleSheet.create({
  scroll: { maxHeight: 520 },
  grid: { flexDirection: "row", flexWrap: "wrap", paddingBottom: 8 },
  tile: {
    width: `${100 / COLUMNS}%`,
    alignItems: "center",
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 4,
    borderRadius: 16,
  },
  tileLabel: { textAlign: "center" },
  plainIcon: {
    width: 48,
    height: 48,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  dashed: { borderWidth: 1.5, borderStyle: "dashed" },
  check: {
    position: "absolute",
    top: 6,
    right: 14,
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
  },
  create: { gap: 12, paddingBottom: 8 },
});

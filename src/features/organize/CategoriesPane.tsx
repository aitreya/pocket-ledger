import { useCallback, useEffect, useState } from "react";
import { Alert, ScrollView, StyleSheet, View } from "react-native";
import {
  BottomSheet,
  Button,
  CategoryIcon,
  EmptyState,
  FAB,
  FAB_CLEARANCE,
  ListGroup,
  ListRow,
  Screen,
} from "@/components";
import {
  createCategory,
  deleteCategory,
  listCategoriesWithUsage,
  updateCategory,
} from "@/dao/categories";
import { resolveCategoryIcon } from "@/lib/categoryIcons";
import {
  CategoryEditorFields,
  EMPTY_CATEGORY_DRAFT,
  type CategoryDraft,
} from "@/components/CategoryEditorFields";
import { useLedgerStore } from "@/store/ledgerStore";
import { useMetaStore } from "@/store/metaStore";
import type { CategoryWithUsage } from "@/types";

export function CategoriesPane() {
  const reloadCategories = useMetaStore((s) => s.reloadCategories);
  const bumpRefresh = useLedgerStore((s) => s.bumpRefresh);

  const [cats, setCats] = useState<CategoryWithUsage[]>([]);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<CategoryWithUsage | null>(null);
  const [draft, setDraft] = useState<CategoryDraft>(EMPTY_CATEGORY_DRAFT);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setCats(await listCategoriesWithUsage());
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const sync = async () => {
    await Promise.all([load(), reloadCategories()]);
    bumpRefresh();
  };

  const openCreate = () => {
    setEditing(null);
    setDraft(EMPTY_CATEGORY_DRAFT);
    setEditorOpen(true);
  };

  const openEdit = (c: CategoryWithUsage) => {
    setEditing(c);
    setDraft({
      name: c.name,
      color: c.color ?? EMPTY_CATEGORY_DRAFT.color,
      icon: resolveCategoryIcon(c.icon),
    });
    setEditorOpen(true);
  };

  const save = async () => {
    const trimmed = draft.name.trim();
    if (!trimmed || busy) return;
    setBusy(true);
    try {
      if (editing) await updateCategory(editing.id, { name: trimmed, color: draft.color, icon: draft.icon });
      else await createCategory(trimmed, draft.color, draft.icon);
      await sync();
      setEditorOpen(false);
    } catch {
      Alert.alert("Couldn’t save", "A category with that name may already exist.");
    } finally {
      setBusy(false);
    }
  };

  const confirmDelete = (c: CategoryWithUsage) => {
    setEditorOpen(false);
    Alert.alert(
      `Delete “${c.name}”?`,
      c.usageCount > 0
        ? `${c.usageCount} transaction${c.usageCount === 1 ? "" : "s"} will become Uncategorized.`
        : "This category has no transactions.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            await deleteCategory(c.id);
            await sync();
          },
        },
      ]
    );
  };

  return (
    <Screen edges={[]}>
      {cats.length === 0 ? (
        <EmptyState
          emoji="🏷️"
          title="No categories"
          subtitle="Add a category to organize your spending."
          ctaLabel="Add category"
          onCta={openCreate}
        />
      ) : (
        <ScrollView contentContainerStyle={styles.content}>
          <ListGroup>
          {cats.map((c) => (
            <ListRow
              key={c.id}
              leading={<CategoryIcon color={c.color} icon={c.icon} size={36} />}
              title={c.name}
              usageCount={c.usageCount}
              onPress={() => openEdit(c)}
            />
          ))}
          </ListGroup>
        </ScrollView>
      )}

      <FAB onPress={openCreate} accessibilityLabel="Add category" />

      <BottomSheet
        visible={editorOpen}
        onClose={() => setEditorOpen(false)}
        title={editing ? "Edit category" : "New category"}
      >
        <View style={styles.editor}>
          <CategoryEditorFields value={draft} onChange={setDraft} autoFocus={!editing} />
          <Button
            label={editing ? "Save changes" : "Create category"}
            onPress={save}
            loading={busy}
            disabled={!draft.name.trim()}
          />
          {editing ? (
            <Button
              label="Delete category"
              variant="ghost"
              onPress={() => confirmDelete(editing)}
            />
          ) : null}
        </View>
      </BottomSheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 8, paddingBottom: FAB_CLEARANCE },
  editor: { gap: 14, paddingBottom: 8 },
});

import { AppIcon } from "@/components/AppIcon";
import { useCallback, useEffect, useState } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Text, TextInput } from "@/components/Text";
import { BottomSheet, Button, EmptyState, ListGroup, ListRow, Screen } from "@/components";
import {
  deleteTag,
  listTagsWithUsage,
  mergeTags,
  renameTag,
} from "@/dao/tags";
import { useLedgerStore } from "@/store/ledgerStore";
import { useMetaStore } from "@/store/metaStore";
import { radius, useTheme } from "@/theme";
import type { TagWithUsage } from "@/types";

export function TagsPane() {
  const { colors } = useTheme();
  const reloadTags = useMetaStore((s) => s.reloadTags);
  const bumpRefresh = useLedgerStore((s) => s.bumpRefresh);

  const [tags, setTags] = useState<TagWithUsage[]>([]);
  const [editing, setEditing] = useState<TagWithUsage | null>(null);
  const [name, setName] = useState("");
  const [mergeMode, setMergeMode] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setTags(await listTagsWithUsage());
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const sync = async () => {
    await Promise.all([load(), reloadTags()]);
    bumpRefresh();
  };

  const openEdit = (t: TagWithUsage) => {
    setEditing(t);
    setName(t.name);
    setMergeMode(false);
  };
  const close = () => setEditing(null);

  const saveRename = async () => {
    if (!editing || !name.trim() || busy) return;
    setBusy(true);
    try {
      await renameTag(editing.id, name.trim());
      await sync();
      close();
    } catch {
      Alert.alert("Couldn’t rename", "A tag with that name may already exist.");
    } finally {
      setBusy(false);
    }
  };

  const doDelete = () => {
    if (!editing) return;
    const t = editing;
    close();
    Alert.alert(
      `Delete “${t.name}”?`,
      t.usageCount > 0
        ? `It will be removed from ${t.usageCount} transaction${t.usageCount === 1 ? "" : "s"}.`
        : "This tag isn’t used anywhere.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            await deleteTag(t.id);
            await sync();
          },
        },
      ]
    );
  };

  const doMerge = async (target: TagWithUsage) => {
    if (!editing) return;
    setBusy(true);
    try {
      await mergeTags(editing.id, target.id);
      await sync();
      close();
    } finally {
      setBusy(false);
    }
  };

  const mergeTargets = tags.filter((t) => t.id !== editing?.id);

  return (
    <Screen edges={[]}>
      {tags.length === 0 ? (
        <EmptyState
          emoji="🔖"
          title="No tags yet"
          subtitle="Tags are created when you add them to a transaction."
        />
      ) : (
        <ScrollView contentContainerStyle={styles.content}>
          <ListGroup>
          {tags.map((t) => (
            <ListRow
              key={t.id}
              icon="bookmark"
              title={t.name}
              usageCount={t.usageCount}
              onPress={() => openEdit(t)}
            />
          ))}
          </ListGroup>
        </ScrollView>
      )}

      <BottomSheet
        visible={editing !== null}
        onClose={close}
        title={mergeMode ? "Merge into…" : "Edit tag"}
      >
        {mergeMode ? (
          <ScrollView style={styles.mergeScroll} keyboardShouldPersistTaps="handled">
            <Text style={[styles.mergeHint, { color: colors.textSecondary }]}>
              “{editing?.name}” will be merged into the tag you pick, then removed.
            </Text>
            {mergeTargets.map((t) => (
              <Pressable
                key={t.id}
                accessibilityRole="button"
                onPress={() => doMerge(t)}
                style={({ pressed }) => [
                  styles.mergeRow,
                  { backgroundColor: pressed ? colors.surfaceHigh : "transparent" },
                ]}
              >
                <AppIcon name="bookmark" size={18} color={colors.textSecondary} />
                <Text style={[styles.name, { color: colors.text }]}>{t.name}</Text>
              </Pressable>
            ))}
            <Button label="Back" variant="ghost" onPress={() => setMergeMode(false)} />
          </ScrollView>
        ) : (
          <View style={styles.editor}>
            <TextInput
              value={name}
              onChangeText={setName}
              placeholder="Tag name"
              placeholderTextColor={colors.textSecondary}
              autoCapitalize="none"
              style={[
                styles.input,
                { color: colors.text, backgroundColor: colors.surfaceHigh },
              ]}
            />
            <Button
              label="Save changes"
              onPress={saveRename}
              loading={busy}
              disabled={!name.trim()}
            />
            {mergeTargets.length > 0 ? (
              <Button
                label="Merge into another tag"
                variant="secondary"
                icon="git-merge-outline"
                onPress={() => setMergeMode(true)}
              />
            ) : null}
            <Button label="Delete tag" variant="ghost" onPress={doDelete} />
          </View>
        )}
      </BottomSheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 8, paddingBottom: 32 },
  name: { flex: 1, fontSize: 16, fontWeight: "500" },
  editor: { gap: 12, paddingBottom: 8 },
  input: {
    borderRadius: radius.input,
    paddingHorizontal: 12,
    paddingVertical: 12,
    fontSize: 16,
  },
  mergeScroll: { maxHeight: 420 },
  mergeHint: { fontSize: 13, lineHeight: 18, marginBottom: 8 },
  mergeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 8,
    borderRadius: radius.input,
  },
});

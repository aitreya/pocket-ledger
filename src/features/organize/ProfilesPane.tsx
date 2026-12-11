import { useCallback, useEffect, useState } from "react";
import { Alert, ScrollView, StyleSheet, View } from "react-native";
import { TextInput } from "@/components/Text";
import { BottomSheet, Button, FAB, FAB_CLEARANCE, ListGroup, ListRow, Screen, useToast } from "@/components";
import {
  createProfile,
  deleteProfile,
  listProfiles,
  renameProfile,
  setDefaultProfile,
} from "@/dao/profiles";
import { useLedgerStore } from "@/store/ledgerStore";
import { useMetaStore } from "@/store/metaStore";
import { radius, useTheme } from "@/theme";
import type { Profile } from "@/types";

export function ProfilesPane() {
  const { colors } = useTheme();
  const toast = useToast();
  const reloadProfiles = useMetaStore((s) => s.reloadProfiles);
  const profileId = useLedgerStore((s) => s.profileId);
  const setProfileId = useLedgerStore((s) => s.setProfileId);
  const bumpRefresh = useLedgerStore((s) => s.bumpRefresh);

  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<Profile | null>(null);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setProfiles(await listProfiles());
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const sync = async () => {
    const fresh = await listProfiles();
    setProfiles(fresh);
    await reloadProfiles();
    if (!fresh.some((p) => p.id === profileId)) {
      const def = fresh.find((p) => p.isDefault) ?? fresh[0];
      if (def) setProfileId(def.id);
    }
    bumpRefresh();
  };

  const openCreate = () => {
    setEditing(null);
    setName("");
    setEditorOpen(true);
  };
  const openEdit = (p: Profile) => {
    setEditing(p);
    setName(p.name);
    setEditorOpen(true);
  };

  const save = async () => {
    const trimmed = name.trim();
    if (!trimmed || busy) return;
    setBusy(true);
    try {
      if (editing) await renameProfile(editing.id, trimmed);
      else await createProfile(trimmed);
      await sync();
      setEditorOpen(false);
    } catch {
      Alert.alert("Couldn’t save", "A profile with that name may already exist.");
    } finally {
      setBusy(false);
    }
  };

  const makeDefault = async (p: Profile) => {
    await setDefaultProfile(p.id);
    await sync();
  };

  const doDelete = () => {
    if (!editing) return;
    const p = editing;
    setEditorOpen(false);
    Alert.alert(`Delete “${p.name}”?`, "", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          try {
            await deleteProfile(p.id);
            await sync();
          } catch (e) {
            const msg =
              e instanceof Error && e.message.includes("only")
                ? e.message
                : "This profile has transactions. Move or delete them first.";
            toast({ message: msg, type: "error" });
          }
        },
      },
    ]);
  };

  return (
    <Screen edges={[]}>
      <ScrollView contentContainerStyle={styles.content}>
        <ListGroup footer="The default profile opens when the app starts. Change it from a profile's editor.">
        {profiles.map((p) => (
          <ListRow
            key={p.id}
            icon="User"
            title={p.name}
            value={p.isDefault ? "Default" : undefined}
            onPress={() => openEdit(p)}
            chevron
          />
        ))}
        </ListGroup>
      </ScrollView>

      <FAB onPress={openCreate} accessibilityLabel="Add profile" />

      <BottomSheet
        visible={editorOpen}
        onClose={() => setEditorOpen(false)}
        title={editing ? "Edit profile" : "New profile"}
      >
        <View style={styles.editor}>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="Profile name"
            placeholderTextColor={colors.textSecondary}
            autoFocus={!editing}
            style={[
              styles.input,
              { color: colors.text, backgroundColor: colors.surfaceHigh },
            ]}
          />
          <Button
            label={editing ? "Save changes" : "Create profile"}
            onPress={save}
            loading={busy}
            disabled={!name.trim()}
          />
          {editing && !editing.isDefault ? (
            <Button
              label="Set as default"
              variant="secondary"
              onPress={() => {
                makeDefault(editing);
                setEditorOpen(false);
              }}
            />
          ) : null}
          {editing ? (
            <Button label="Delete profile" variant="ghost" onPress={doDelete} />
          ) : null}
        </View>
      </BottomSheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 8, paddingBottom: FAB_CLEARANCE },
  editor: { gap: 12, paddingBottom: 8 },
  input: {
    borderRadius: radius.input,
    paddingHorizontal: 12,
    paddingVertical: 12,
    fontSize: 16,
  },
});

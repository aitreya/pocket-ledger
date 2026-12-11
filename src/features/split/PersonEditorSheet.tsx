import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { BottomSheet, Button, TextField, useToast } from "@/components";
import { createPerson, updatePerson } from "@/dao/people";
import { haptics } from "@/lib/haptics";

interface PersonEditorSheetProps {
  visible: boolean;
  onClose: () => void;
  /** null → create a new person. */
  person: { id: string; name: string; phone: string | null } | null;
  onSaved: () => void;
}

/** Add or rename someone you split with. Used by the Split tab and person screen. */
export function PersonEditorSheet({ visible, onClose, person, onSaved }: PersonEditorSheetProps) {
  const toast = useToast();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setName(person?.name ?? "");
    setPhone(person?.phone ?? "");
  }, [visible, person]);

  const save = async () => {
    const n = name.trim();
    if (busy || !n) return;
    setBusy(true);
    try {
      if (person) await updatePerson(person.id, { name: n, phone: phone.trim() || null });
      else await createPerson({ name: n, phone: phone.trim() || null });
      haptics.confirm();
      onSaved();
      onClose();
    } catch {
      // The name column is UNIQUE NOCASE: a duplicate is the only likely failure.
      haptics.reject();
      toast({ message: "That name is already taken.", type: "error" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <BottomSheet visible={visible} onClose={onClose} title={person ? "Edit person" : "New person"}>
      <View style={styles.body}>
        <TextField
          label="Name"
          value={name}
          onChangeText={setName}
          placeholder="e.g. Sadiq"
          autoFocus={!person}
          autoCapitalize="words"
          returnKeyType="done"
          onSubmitEditing={save}
        />
        <TextField
          label="Phone (optional)"
          value={phone}
          onChangeText={setPhone}
          placeholder="For UPI reminders"
          keyboardType="phone-pad"
        />
        <Button
          label={person ? "Save" : "Add person"}
          onPress={save}
          loading={busy}
          disabled={!name.trim()}
          fullWidth
        />
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: 14, paddingBottom: 8 },
});

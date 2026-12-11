import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { Text } from "@/components/Text";
import { BottomSheet, Button, TextField, useToast } from "@/components";
import { useAutomationStore } from "@/store/automationStore";
import { useTheme } from "@/theme";

interface OwnNameSheetProps {
  visible: boolean;
  onClose: () => void;
}

/** Sets the user's own name, used to flag transfers between their own accounts. */
export function OwnNameSheet({ visible, onClose }: OwnNameSheetProps) {
  const { colors, typography } = useTheme();
  const toast = useToast();
  const ownName = useAutomationStore((s) => s.ownName);
  const setOwnName = useAutomationStore((s) => s.setOwnName);
  const [draft, setDraft] = useState(ownName ?? "");

  useEffect(() => {
    if (visible) setDraft(ownName ?? "");
  }, [visible, ownName]);

  const save = async (value: string | null) => {
    await setOwnName(value);
    toast({ message: value?.trim() ? "Name saved" : "Name cleared", type: "success" });
    onClose();
  };

  return (
    <BottomSheet visible={visible} onClose={onClose} title="Your name">
      <View style={styles.body}>
        <Text style={[typography.footnote, { color: colors.textSecondary }]}>
          When a bank alert names you as the sender or receiver, the review card
          says it looks like a transfer between your own accounts. Nothing is
          skipped or added automatically; you still decide.
        </Text>
        <TextField
          label="Full name, as your bank shows it"
          value={draft}
          onChangeText={setDraft}
          placeholder="e.g. Asha Verma"
          autoCapitalize="words"
          autoCorrect={false}
          returnKeyType="done"
          onSubmitEditing={() => save(draft)}
          hint="It must match the whole name, so family members aren't flagged."
        />
        <Button label="Save" onPress={() => save(draft)} />
        {ownName ? (
          <Button label="Clear" variant="secondary" onPress={() => save(null)} />
        ) : null}
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: 14, paddingBottom: 8 },
});

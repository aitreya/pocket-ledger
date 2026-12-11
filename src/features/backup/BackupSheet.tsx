import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { Text } from "@/components/Text";
import { BottomSheet, Button, useToast } from "@/components";
import { type CreatedBackup, createBackup, shareBackup } from "@/backup/export";
import { useTheme } from "@/theme";

interface BackupSheetProps {
  visible: boolean;
  onClose: () => void;
  onBackedUp: (backup: CreatedBackup) => void;
}

export function BackupSheet({ visible, onClose, onBackedUp }: BackupSheetProps) {
  const { colors } = useTheme();
  const toast = useToast();
  const [working, setWorking] = useState(false);

  const doBackup = async () => {
    if (working) return;
    setWorking(true);
    let backup: CreatedBackup | null = null;
    try {
      backup = await createBackup();
      await shareBackup(backup);
      onBackedUp(backup);
    } catch (e) {
      const message = e instanceof Error ? e.message : "Backup failed.";
      toast({
        message: backup ? `Backup created, but sharing failed: ${message}` : message,
        type: "error",
      });
    } finally {
      setWorking(false);
    }
  };

  return (
    <BottomSheet visible={visible} onClose={onClose} title="Back up everything">
      <View style={styles.body}>
        <Text style={[styles.hint, { color: colors.textSecondary }]}>
          Saves everything into one file: transactions, splits, people,
          accounts, categories, tags, rules, captured SMS and settings.
        </Text>
        <Text style={[styles.hint, { color: colors.textSecondary }]}>
          Keep it somewhere off this phone (Drive, Files, or email it to
          yourself). It’s the only way to get your data back after a reinstall
          or on a new phone.
        </Text>
        <Text style={[styles.warn, { color: colors.text }]}>
          The file isn’t encrypted. Anyone who has it can read your ledger.
        </Text>
        <Button
          label={working ? "Creating backup…" : "Create & share"}
          icon="share-outline"
          onPress={doBackup}
          loading={working}
        />
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: 12, paddingBottom: 8 },
  hint: { fontSize: 13, lineHeight: 19 },
  warn: { fontSize: 13, lineHeight: 19, fontWeight: "600" },
});

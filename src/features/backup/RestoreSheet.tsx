import { format } from "date-fns";
import * as DocumentPicker from "expo-document-picker";
import { useEffect, useState } from "react";
import { Alert, ScrollView, StyleSheet, View } from "react-native";
import { Text } from "@/components/Text";
import { BottomSheet, Button, useToast } from "@/components";
import type { BackupMeta } from "@/backup/format";
import {
  type BackupInspection,
  discardStagedBackup,
  inspectBackup,
} from "@/backup/inspect";
import { restoreStagedBackup } from "@/backup/restore";
import { useTheme } from "@/theme";

type Phase = "choose" | "inspecting" | "preview" | "restoring";

interface RestoreSheetProps {
  visible: boolean;
  onClose: () => void;
  onRestored: (meta: BackupMeta) => void;
}

/** Secondary tables worth showing in the summary, in display order. */
const DETAIL_ROWS: [table: string, singular: string, plural: string][] = [
  ["profiles", "profile", "profiles"],
  ["categories", "category", "categories"],
  ["tags", "tag", "tags"],
  ["accounts", "account", "accounts"],
  ["people", "person", "people"],
  ["transaction_splits", "split line", "split lines"],
  ["raw_messages", "captured SMS", "captured SMS"],
  ["merchant_routes", "merchant route", "merchant routes"],
  ["parsing_rules", "parsing rule", "parsing rules"],
];

const plural = (n: number, one: string, many: string) =>
  `${n.toLocaleString()} ${n === 1 ? one : many}`;

function detailLine(counts: Record<string, number>): string {
  return DETAIL_ROWS.filter(([t]) => (counts[t] ?? 0) > 0)
    .map(([t, one, many]) => plural(counts[t], one, many))
    .join(" · ");
}

function rangeLabel(meta: BackupMeta): string | null {
  if (meta.txMinTs == null || meta.txMaxTs == null) return null;
  const a = format(new Date(meta.txMinTs), "MMM yyyy");
  const b = format(new Date(meta.txMaxTs), "MMM yyyy");
  return a === b ? a : `${a} – ${b}`;
}

export function RestoreSheet({ visible, onClose, onRestored }: RestoreSheetProps) {
  const { colors } = useTheme();
  const toast = useToast();
  const [phase, setPhase] = useState<Phase>("choose");
  const [inspection, setInspection] = useState<BackupInspection | null>(null);

  // Fresh start each time the sheet opens.
  useEffect(() => {
    if (visible) {
      setPhase("choose");
      setInspection(null);
    }
  }, [visible]);

  const close = () => {
    if (phase === "restoring") return;
    if (inspection) discardStagedBackup();
    onClose();
  };

  const pickFile = async () => {
    try {
      const res = await DocumentPicker.getDocumentAsync({
        // .ledgerbak has no registered MIME type; the file is checked by content.
        type: "*/*",
        copyToCacheDirectory: true,
        multiple: false,
      });
      if (res.canceled) return;
      setPhase("inspecting");
      setInspection(await inspectBackup(res.assets[0].uri));
      setPhase("preview");
    } catch (e) {
      setInspection(null);
      setPhase("choose");
      toast({
        message: e instanceof Error ? e.message : "Couldn't read that file.",
        type: "error",
      });
    }
  };

  const doRestore = async () => {
    setPhase("restoring");
    try {
      const meta = await restoreStagedBackup();
      setInspection(null);
      onRestored(meta);
    } catch (e) {
      // The staged copy is discarded either way; start over from the picker.
      setInspection(null);
      setPhase("choose");
      toast({
        message: e instanceof Error ? e.message : "Restore failed.",
        type: "error",
      });
    }
  };

  const confirmRestore = () => {
    Alert.alert(
      "Replace all data?",
      "Everything on this phone (transactions, splits, people, rules, captured SMS and settings) will be replaced by this backup.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Continue",
          style: "destructive",
          onPress: () =>
            Alert.alert(
              "Are you sure?",
              "A copy of your current data is kept, so you can undo this from Settings → Advanced.",
              [
                { text: "Cancel", style: "cancel" },
                { text: "Restore", style: "destructive", onPress: doRestore },
              ]
            ),
        },
      ]
    );
  };

  const meta = inspection?.meta;
  const txCount = inspection?.counts.transactions ?? 0;
  const currentTx = inspection?.current.transactions ?? 0;
  const range = meta ? rangeLabel(meta) : null;
  const details = inspection ? detailLine(inspection.counts) : "";

  return (
    <BottomSheet visible={visible} onClose={close} title="Restore backup">
      {!inspection || !meta ? (
        <View style={styles.body}>
          <Text style={[styles.hint, { color: colors.textSecondary }]}>
            Pick a .ledgerbak file made with “Back up everything”. You’ll see
            what’s in it before anything changes.
          </Text>
          <Button
            label={phase === "inspecting" ? "Checking file…" : "Choose backup file"}
            icon="document-attach-outline"
            onPress={pickFile}
            loading={phase === "inspecting"}
          />
        </View>
      ) : (
        <ScrollView style={styles.scroll} contentContainerStyle={styles.body}>
          <View style={[styles.card, { backgroundColor: colors.surfaceHigh }]}>
            <Text style={[styles.cardLabel, { color: colors.textSecondary }]}>
              Backup from {format(new Date(meta.exportedAt), "d MMM yyyy, h:mm a")} ·
              app {meta.appVersion}
            </Text>
            <Text style={[styles.bigCount, { color: colors.text }]}>
              {plural(txCount, "transaction", "transactions")}
            </Text>
            {range ? (
              <Text style={[styles.range, { color: colors.textSecondary }]}>{range}</Text>
            ) : null}
            {details ? (
              <Text style={[styles.details, { color: colors.textSecondary }]}>{details}</Text>
            ) : null}
          </View>

          <Text style={[styles.hint, { color: colors.textSecondary }]}>
            On this phone now: {plural(currentTx, "transaction", "transactions")}
          </Text>

          <Text style={[styles.warn, { color: colors.text }]}>
            Restoring replaces ALL data on this phone. Your current data is
            kept as a copy you can go back to from Settings → Advanced → Undo
            last restore.
          </Text>

          <Button
            label="Replace all data"
            icon="refresh-outline"
            variant="destructive"
            onPress={confirmRestore}
            loading={phase === "restoring"}
          />
          <Button
            label="Choose a different file"
            variant="ghost"
            onPress={pickFile}
            disabled={phase === "restoring"}
          />
        </ScrollView>
      )}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  scroll: { maxHeight: 480 },
  body: { gap: 12, paddingBottom: 8 },
  hint: { fontSize: 13, lineHeight: 19 },
  warn: { fontSize: 13, lineHeight: 19, fontWeight: "600" },
  card: { borderRadius: 14, padding: 16, gap: 4 },
  cardLabel: { fontSize: 12, fontWeight: "600" },
  bigCount: { fontSize: 24, fontWeight: "800" },
  range: { fontSize: 14, fontWeight: "500" },
  details: { fontSize: 13, lineHeight: 19, marginTop: 4 },
});

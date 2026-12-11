import { formatDistanceToNow } from "date-fns";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Alert, ScrollView, StyleSheet, View } from "react-native";
import { Text } from "@/components/Text";
import {
  BottomSheet,
  Button,
  Chip,
  ListGroup,
  ListRow,
  MonthSwitcher,
  Screen,
  SegmentedControl,
  useToast,
} from "@/components";
import { getLastBackupAt } from "@/backup/export";
import type { BackupMeta } from "@/backup/format";
import { hasSafetySnapshot, undoLastRestore } from "@/backup/restore";
import type { ImportSummary } from "@/dao/import";
import {
  countTransactions,
  getAllTransactionsForExport,
  getTransactionsForExport,
  wipeAllData,
} from "@/dao/transactions";
import { getDatabaseSizeBytes } from "@/db/client";
import { afterRestore } from "@/features/backup/afterRestore";
import { BackupSheet } from "@/features/backup/BackupSheet";
import { RestoreSheet } from "@/features/backup/RestoreSheet";
import { ImportSheet } from "@/features/import/ImportSheet";
import { buildCSV, csvFileName } from "@/lib/csv";
import { monthBounds, monthKey, monthLabel } from "@/lib/date";
import { formatBytes, shareCSV } from "@/lib/export";
import { useLedgerStore } from "@/store/ledgerStore";
import { useMetaStore } from "@/store/metaStore";
import { useTheme } from "@/theme";

/** Backup, restore, CSV in and out, and the wipe, all in one place. */
export default function DataScreen() {
  const { colors, typography } = useTheme();
  const router = useRouter();
  const toast = useToast();

  const profileId = useLedgerStore((s) => s.profileId);
  const month = useLedgerStore((s) => s.month);
  const refreshKey = useLedgerStore((s) => s.refreshKey);
  const bumpRefresh = useLedgerStore((s) => s.bumpRefresh);
  const profiles = useMetaStore((s) => s.profiles);
  const reloadTags = useMetaStore((s) => s.reloadTags);

  const [lastBackupAt, setLastBackupAt] = useState<number | null>(null);
  const [txCount, setTxCount] = useState<number | null>(null);
  const [dbSize, setDbSize] = useState(0);
  const [canUndoRestore, setCanUndoRestore] = useState(false);

  const [backupOpen, setBackupOpen] = useState(false);
  const [restoreOpen, setRestoreOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [expProfileId, setExpProfileId] = useState<string | null>(profileId);
  const [expMonth, setExpMonth] = useState<Date>(month);
  const [expScope, setExpScope] = useState<"month" | "all">("month");
  const [exporting, setExporting] = useState(false);

  const load = useCallback(async () => {
    setLastBackupAt(await getLastBackupAt().catch(() => null));
    setTxCount(await countTransactions());
    setDbSize(getDatabaseSizeBytes());
    setCanUndoRestore(hasSafetySnapshot());
  }, []);

  // Re-read after any data change: a restore (or its undo) rewrites all of it.
  useEffect(() => {
    load();
  }, [load, refreshKey]);

  const onRestored = async (meta: BackupMeta) => {
    setRestoreOpen(false);
    await afterRestore();
    router.navigate("/");
    const n = meta.counts.transactions ?? 0;
    toast({ message: `Restored ${n.toLocaleString("en-IN")} transaction${n === 1 ? "" : "s"}`, type: "success" });
  };

  const confirmUndoRestore = () => {
    Alert.alert(
      "Undo last restore?",
      "Puts back your data exactly as it was right before the last restore. Anything added since then will be lost.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Undo restore",
          style: "destructive",
          onPress: async () => {
            try {
              await undoLastRestore();
              await afterRestore();
              await load();
              toast({ message: "Restore undone.", type: "success" });
            } catch (e) {
              toast({ message: e instanceof Error ? e.message : "Couldn't undo the restore.", type: "error" });
            }
          },
        },
      ]
    );
  };

  const onImported = (summary: ImportSummary) => {
    setImportOpen(false);
    const parts = [`${summary.imported} imported`];
    if (summary.skipped > 0) parts.push(`${summary.skipped} duplicate${summary.skipped === 1 ? "" : "s"} skipped`);
    if (summary.createdCategories.length > 0) {
      const n = summary.createdCategories.length;
      parts.push(`${n} new categor${n === 1 ? "y" : "ies"}`);
    }
    toast({ message: parts.join(" · "), type: "success" });
  };

  const openExport = () => {
    setExpProfileId(profileId);
    setExpMonth(month);
    setExpScope("month");
    setExportOpen(true);
  };

  const doExport = async () => {
    if (!expProfileId || exporting) return;
    setExporting(true);
    try {
      const name = profiles.find((p) => p.id === expProfileId)?.name ?? "profile";
      const all = expScope === "all";
      let rows;
      if (all) {
        rows = await getAllTransactionsForExport(expProfileId);
      } else {
        const { start, end } = monthBounds(expMonth);
        rows = await getTransactionsForExport(expProfileId, start, end);
      }
      const csv = buildCSV(rows, name);
      await shareCSV(csvFileName(name, all ? "all" : monthKey(expMonth)), csv);
      setExportOpen(false);
      toast({
        message: `Exported ${all ? "all time" : monthLabel(expMonth)} · ${rows.length} row${rows.length === 1 ? "" : "s"}`,
        type: "success",
      });
    } catch (e) {
      toast({ message: e instanceof Error ? e.message : "Export failed.", type: "error" });
    } finally {
      setExporting(false);
    }
  };

  const confirmWipe = () => {
    Alert.alert(
      "Wipe all data?",
      "This deletes every transaction, tag, split and captured message. Categories, profiles, people and automation settings are kept.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Continue",
          style: "destructive",
          onPress: () =>
            Alert.alert("Are you absolutely sure?", "This can’t be undone.", [
              { text: "Cancel", style: "cancel" },
              {
                text: "Wipe everything",
                style: "destructive",
                onPress: async () => {
                  await wipeAllData();
                  await reloadTags();
                  bumpRefresh();
                  await load();
                  toast({ message: "All transaction data wiped." });
                },
              },
            ]),
        },
      ]
    );
  };

  return (
    <Screen edges={[]}>
      <ScrollView contentContainerStyle={styles.content}>
        <ListGroup
          title="Backup"
          footer="A backup holds everything: transactions, splits, accounts, rules and messages."
        >
          <ListRow
            icon="CloudArrowUp"
            title="Back up now"
            subtitle={
              lastBackupAt
                ? `Last backup ${formatDistanceToNow(lastBackupAt, { addSuffix: true })}`
                : "Never backed up"
            }
            onPress={() => setBackupOpen(true)}
            chevron
          />
          <ListRow
            icon="ArrowCounterClockwise"
            title="Restore from backup"
            onPress={() => setRestoreOpen(true)}
            chevron
          />
          {canUndoRestore ? (
            <ListRow
              icon="ArrowUUpLeft"
              title="Undo last restore"
              subtitle="Go back to your data from before the last restore"
              onPress={confirmUndoRestore}
              chevron
            />
          ) : null}
        </ListGroup>

        <ListGroup title="Spreadsheet" footer="CSV opens in Google Sheets or Excel. It isn’t a full backup.">
          <ListRow icon="Download" title="Import CSV" onPress={() => setImportOpen(true)} chevron />
          <ListRow icon="Export" title="Export CSV" onPress={openExport} chevron />
        </ListGroup>

        <ListGroup
          footer={
            txCount == null
              ? undefined
              : `${txCount.toLocaleString("en-IN")} transaction${txCount === 1 ? "" : "s"} · ${formatBytes(dbSize)}`
          }
        >
          <ListRow icon="Trash" title="Wipe all data" onPress={confirmWipe} destructive />
        </ListGroup>
      </ScrollView>

      <BottomSheet visible={exportOpen} onClose={() => setExportOpen(false)} title="Export CSV">
        <View style={styles.sheet}>
          {profiles.length > 1 ? (
            <View style={styles.chips}>
              {profiles.map((p) => (
                <Chip
                  key={p.id}
                  label={p.name}
                  selected={p.id === expProfileId}
                  onPress={() => setExpProfileId(p.id)}
                />
              ))}
            </View>
          ) : null}
          <SegmentedControl
            segments={[
              { label: "One month", value: "month" },
              { label: "All time", value: "all" },
            ]}
            value={expScope}
            onChange={setExpScope}
          />
          {expScope === "month" ? (
            <View style={[styles.monthBox, { backgroundColor: colors.surfaceHigh }]}>
              <MonthSwitcher
                date={expMonth}
                onPrev={() => setExpMonth((d) => new Date(d.getFullYear(), d.getMonth() - 1, 1))}
                onNext={() => setExpMonth((d) => new Date(d.getFullYear(), d.getMonth() + 1, 1))}
              />
            </View>
          ) : null}
          <Text style={[typography.footnote, { color: colors.textSecondary }]}>
            No splits, accounts, rules or messages. Use Back up now for those.
          </Text>
          <Button
            label="Export & share"
            icon="share-outline"
            onPress={doExport}
            loading={exporting}
            disabled={!expProfileId}
          />
        </View>
      </BottomSheet>

      <ImportSheet visible={importOpen} onClose={() => setImportOpen(false)} onImported={onImported} />

      <BackupSheet
        visible={backupOpen}
        onClose={() => setBackupOpen(false)}
        onBackedUp={(b) => {
          setBackupOpen(false);
          setLastBackupAt(b.meta.exportedAt);
          toast({ message: `Backup created · ${b.fileName}`, type: "success" });
        }}
      />

      <RestoreSheet visible={restoreOpen} onClose={() => setRestoreOpen(false)} onRestored={onRestored} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 48, gap: 28 },
  sheet: { gap: 14, paddingBottom: 8 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  monthBox: { borderRadius: 14, paddingVertical: 8, alignItems: "center" },
});

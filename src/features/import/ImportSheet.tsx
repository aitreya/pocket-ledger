import { format } from "date-fns";
import * as DocumentPicker from "expo-document-picker";
import { File } from "expo-file-system";
import { useEffect, useMemo, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { Text } from "@/components/Text";
import {
  BottomSheet,
  Button,
  Chip,
  SettingsToggleRow,
  useToast,
} from "@/components";
import type { ImportSummary } from "@/dao/import";
import { importTransactions } from "@/dao/import";
import {
  CsvParseError,
  parseImportCsv,
  type ParseResult,
} from "@/lib/csvImport";
import { useLedgerStore } from "@/store/ledgerStore";
import { useMetaStore } from "@/store/metaStore";
import { useTheme } from "@/theme";

type Phase = "choose" | "parsing" | "preview" | "importing";

interface ImportSheetProps {
  visible: boolean;
  onClose: () => void;
  onImported: (summary: ImportSummary) => void;
}

/** Looks like the native module is missing (app not rebuilt after install). */
const isMissingNativeModule = (e: unknown): boolean =>
  e instanceof Error &&
  /native module|ExpoDocumentPicker|cannot find/i.test(e.message);

function dateRangeLabel(rows: ParseResult["rows"]): string {
  if (rows.length === 0) return "";
  let min = rows[0].timestamp;
  let max = rows[0].timestamp;
  for (const r of rows) {
    if (r.timestamp < min) min = r.timestamp;
    if (r.timestamp > max) max = r.timestamp;
  }
  const a = format(new Date(min), "d MMM yyyy");
  const b = format(new Date(max), "d MMM yyyy");
  return a === b ? a : `${a} – ${b}`;
}

export function ImportSheet({ visible, onClose, onImported }: ImportSheetProps) {
  const { colors } = useTheme();
  const toast = useToast();
  const profiles = useMetaStore((s) => s.profiles);
  const categories = useMetaStore((s) => s.categories);
  const reloadCategories = useMetaStore((s) => s.reloadCategories);
  const reloadTags = useMetaStore((s) => s.reloadTags);
  const currentProfileId = useLedgerStore((s) => s.profileId);
  const bumpRefresh = useLedgerStore((s) => s.bumpRefresh);

  const [phase, setPhase] = useState<Phase>("choose");
  const [result, setResult] = useState<ParseResult | null>(null);
  const [pid, setPid] = useState<string | null>(currentProfileId);
  const [skipDuplicates, setSkipDuplicates] = useState(true);

  // Fresh start each time the sheet opens.
  useEffect(() => {
    if (visible) {
      setPhase("choose");
      setResult(null);
      setPid(currentProfileId);
      setSkipDuplicates(true);
    }
  }, [visible, currentProfileId]);

  const newCategories = useMemo(() => {
    if (!result) return [] as string[];
    const existing = new Set(categories.map((c) => c.name.toLowerCase()));
    const fresh = new Set<string>();
    for (const r of result.rows) {
      const name = r.categoryName?.trim();
      if (name && !existing.has(name.toLowerCase())) fresh.add(name);
    }
    return [...fresh];
  }, [result, categories]);

  const pickFile = async () => {
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: [
          "text/csv",
          "text/comma-separated-values",
          "application/csv",
          "application/vnd.ms-excel",
          "text/plain",
          "*/*",
        ],
        copyToCacheDirectory: true,
        multiple: false,
      });
      if (res.canceled) return;
      setPhase("parsing");
      const content = await new File(res.assets[0].uri).text();
      setResult(parseImportCsv(content));
      setPhase("preview");
    } catch (e) {
      setPhase("choose");
      const message = isMissingNativeModule(e)
        ? "Rebuild the app (npx expo run:android) to enable file import, then try again."
        : e instanceof CsvParseError
          ? e.message
          : e instanceof Error
            ? e.message
            : "Couldn't read that file.";
      toast({ message, type: "error" });
    }
  };

  const doImport = async () => {
    if (!result || !pid) return;
    setPhase("importing");
    try {
      const summary = await importTransactions(result.rows, {
        profileId: pid,
        skipDuplicates,
      });
      await reloadCategories();
      await reloadTags();
      bumpRefresh();
      onImported(summary);
    } catch (e) {
      setPhase("preview");
      toast({
        message: e instanceof Error ? e.message : "Import failed.",
        type: "error",
      });
    }
  };

  const validCount = result?.rows.length ?? 0;
  const errorCount = result?.errors.length ?? 0;

  return (
    <BottomSheet visible={visible} onClose={onClose} title="Import CSV">
      {phase === "choose" || phase === "parsing" ? (
        <View style={styles.chooseBody}>
          <Text style={[styles.hint, { color: colors.textSecondary }]}>
            Pick a .csv file. Works with this app's own export and common
            external formats (Time, Type, Amount, Category, Notes). Accounts
            aren't imported.
          </Text>
          <Button
            label={phase === "parsing" ? "Reading…" : "Choose CSV file"}
            icon="document-attach-outline"
            onPress={pickFile}
            loading={phase === "parsing"}
          />
        </View>
      ) : (
        <ScrollView
          style={styles.previewScroll}
          contentContainerStyle={styles.previewBody}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.formatRow}>
            <Text style={[styles.formatChip, { backgroundColor: colors.surfaceHigh, color: colors.textSecondary }]}>
              {result?.formatLabel}
            </Text>
          </View>

          <View style={[styles.summaryCard, { backgroundColor: colors.surfaceHigh }]}>
            <Text style={[styles.bigCount, { color: colors.text }]}>
              {validCount} transaction{validCount === 1 ? "" : "s"}
            </Text>
            {validCount > 0 ? (
              <Text style={[styles.rangeText, { color: colors.textSecondary }]}>
                {dateRangeLabel(result!.rows)}
              </Text>
            ) : null}
          </View>

          {newCategories.length > 0 ? (
            <Text style={[styles.note, { color: colors.textSecondary }]}>
              Creates {newCategories.length} new categor
              {newCategories.length === 1 ? "y" : "ies"}:{" "}
              <Text style={{ color: colors.text }}>
                {newCategories.slice(0, 6).join(", ")}
                {newCategories.length > 6 ? "…" : ""}
              </Text>
            </Text>
          ) : null}

          {errorCount > 0 ? (
            <View style={styles.errorBox}>
              <Text style={[styles.errorTitle, { color: colors.text }]}>
                {errorCount} row{errorCount === 1 ? "" : "s"} skipped (couldn't read)
              </Text>
              {result!.errors.slice(0, 3).map((er) => (
                <Text key={er.line} style={[styles.errorLine, { color: colors.textSecondary }]}>
                  Line {er.line}: {er.reason}
                </Text>
              ))}
              {errorCount > 3 ? (
                <Text style={[styles.errorLine, { color: colors.textSecondary }]}>
                  …and {errorCount - 3} more
                </Text>
              ) : null}
            </View>
          ) : null}

          {profiles.length > 1 ? (
            <>
              <Text style={[styles.label, { color: colors.textSecondary }]}>
                Import into
              </Text>
              <View style={styles.profileChips}>
                {profiles.map((p) => (
                  <Chip
                    key={p.id}
                    label={p.name}
                    selected={p.id === pid}
                    onPress={() => setPid(p.id)}
                  />
                ))}
              </View>
            </>
          ) : null}

          <View style={[styles.toggleWrap, { backgroundColor: colors.surfaceHigh }]}>
            <SettingsToggleRow
              label="Skip duplicates"
              subtitle="Don't re-add rows that match an existing transaction."
              value={skipDuplicates}
              onValueChange={setSkipDuplicates}
            />
          </View>

          <Button
            label={`Import ${validCount} transaction${validCount === 1 ? "" : "s"}`}
            icon="checkmark-circle-outline"
            onPress={doImport}
            loading={phase === "importing"}
            disabled={validCount === 0 || !pid}
          />
          <Button
            label="Choose a different file"
            variant="ghost"
            onPress={pickFile}
            disabled={phase === "importing"}
          />
        </ScrollView>
      )}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  chooseBody: { gap: 14, paddingBottom: 8 },
  hint: { fontSize: 13, lineHeight: 19 },
  previewScroll: { maxHeight: 440 },
  previewBody: { gap: 12, paddingBottom: 8 },
  formatRow: { flexDirection: "row" },
  formatChip: {
    fontSize: 12,
    fontWeight: "600",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    overflow: "hidden",
  },
  summaryCard: { borderRadius: 14, padding: 16, gap: 4 },
  bigCount: { fontSize: 24, fontWeight: "800" },
  rangeText: { fontSize: 14, fontWeight: "500" },
  note: { fontSize: 13, lineHeight: 19 },
  errorBox: { gap: 3 },
  errorTitle: { fontSize: 13, fontWeight: "700" },
  errorLine: { fontSize: 12, lineHeight: 17 },
  label: { fontSize: 13, fontWeight: "600", marginTop: 2 },
  profileChips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  toggleWrap: { borderRadius: 14, overflow: "hidden" },
});

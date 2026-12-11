import { AppIcon } from "@/components/AppIcon";
import { Avatar } from "@/components/Avatar";
import { displayMerchant } from "@/lib/merchantName";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Alert, ScrollView, StyleSheet, View } from "react-native";
import { Text, TextInput } from "@/components/Text";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ListGroup, ListRow, PressScale, SegmentedControl, useToast } from "@/components";
import { removeSplit, saveSplit, getSplitsForTransaction } from "@/dao/splits";
import { getTransaction } from "@/dao/transactions";
import { PersonPickerSheet } from "@/features/split/PersonPickerSheet";
import { haptics } from "@/lib/haptics";
import { formatAmount, parseAmount, RUPEE, sanitizeAmountInput } from "@/lib/money";
import {
  splitAllOnOthers,
  splitEqually,
  sumShares,
  toPaise,
  unassigned,
} from "@/lib/split";
import { useLedgerStore } from "@/store/ledgerStore";
import { tabularNums, typography, useTheme } from "@/theme";
import type { Person, SplitMethod } from "@/types";

/** One editable participant row. `personId: null` is me. */
interface Row {
  key: string;
  personId: string | null;
  name: string;
  raw: string;
  /** Already paid back — guards against removing them by accident. */
  settled: number;
}

const ME_KEY = "me";

export default function SplitScreen() {
  const { txId } = useLocalSearchParams<{ txId: string }>();
  const router = useRouter();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const bumpRefresh = useLedgerStore((s) => s.bumpRefresh);

  const [loading, setLoading] = useState(true);
  const [total, setTotal] = useState(0);
  const [txLabel, setTxLabel] = useState("");
  const [wasSplit, setWasSplit] = useState(false);
  const [method, setMethod] = useState<SplitMethod>("EQUAL");
  const [rows, setRows] = useState<Row[]>([]);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      const tx = await getTransaction(txId);
      if (!active) return;
      if (!tx) {
        setLoading(false);
        return;
      }
      const splits = await getSplitsForTransaction(txId);
      if (!active) return;

      setTotal(tx.amount);
      setTxLabel(tx.note?.trim() || tx.categoryName || "Transaction");
      setWasSplit(splits.length > 0);
      // An existing split reopens in Exact so the saved shares are preserved
      // verbatim; a fresh one starts Equally (the common case).
      setMethod(splits.length > 0 ? "EXACT" : "EQUAL");
      setRows([
        {
          key: ME_KEY,
          personId: null,
          name: "You",
          raw: String(splits.length > 0 ? (tx.myShare ?? tx.amount) : tx.amount),
          settled: 0,
        },
        ...splits.map((s) => ({
          key: s.personId,
          personId: s.personId,
          name: s.personName,
          raw: String(s.amount),
          settled: s.settledAmount,
        })),
      ]);
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [txId]);

  const shares = useMemo(() => rows.map((r) => parseAmount(r.raw)), [rows]);
  const left = unassigned(total, shares);
  const balanced = toPaise(left) === 0;
  const others = rows.filter((r) => r.personId);
  const myShare = parseAmount(rows.find((r) => r.key === ME_KEY)?.raw ?? "0");
  // A negative own share means the others' shares exceed the total — balanced on
  // paper, nonsense in the totals. The DAO rejects it too; this just keeps the
  // Save button honest about it.
  const canSave =
    balanced &&
    toPaise(myShare) >= 0 &&
    others.some((r) => toPaise(parseAmount(r.raw)) > 0);

  /**
   * Rewrites every share for the current participant set (Equally mode). Keyed
   * off ME_KEY rather than position so the stray paise always lands on my share
   * even if the row order ever changes.
   */
  const redistribute = (next: Row[]): Row[] => {
    const [mine, ...theirs] = splitEqually(total, next.length);
    let i = 0;
    return next.map((r) => ({
      ...r,
      raw: String(r.key === ME_KEY ? mine : theirs[i++]),
    }));
  };

  const setMethodAndSync = (m: SplitMethod) => {
    setMethod(m);
    if (m === "EQUAL") setRows((prev) => redistribute(prev));
  };

  /** Re-runs the equal split after the participant set changes. */
  const applyRows = (next: Row[]) =>
    setRows(method === "EQUAL" ? redistribute(next) : next);

  const removePerson = (personId: string) =>
    applyRows(rows.filter((r) => r.personId !== personId));

  /**
   * Dropping someone who already paid back throws away that record, so it asks
   * first. Kept outside setRows — a state updater must stay pure, or React's
   * dev-mode double-invoke fires the confirmation twice.
   */
  const confirmRemovePerson = (row: Row) => {
    if (!row.personId) return;
    const personId = row.personId;
    if (row.settled <= 0) {
      removePerson(personId);
      return;
    }
    Alert.alert(
      `Remove ${row.name}?`,
      `They've already paid back ${formatAmount(row.settled)}. Removing them from this split discards that record.`,
      [
        { text: "Keep", style: "cancel" },
        {
          text: "Remove",
          style: "destructive",
          onPress: () => removePerson(personId),
        },
      ]
    );
  };

  const togglePerson = (person: Person) => {
    const existing = rows.find((r) => r.personId === person.id);
    if (existing) {
      confirmRemovePerson(existing);
      return;
    }
    applyRows([
      ...rows,
      { key: person.id, personId: person.id, name: person.name, raw: "0", settled: 0 },
    ]);
  };

  const editShare = (key: string, text: string) => {
    setMethod("EXACT"); // typing an amount is an implicit switch out of Equally
    setRows((prev) =>
      prev.map((r) => (r.key === key ? { ...r, raw: sanitizeAmountInput(text) } : r))
    );
  };

  /** "I paid for someone else" — my share drops to zero, the rest splits evenly. */
  const zeroMyShare = () => {
    if (!others.length) {
      toast({ message: "Add someone to split with first.", type: "info" });
      return;
    }
    const [mine, ...theirs] = splitAllOnOthers(total, others.length);
    // Built outside setRows so the `i++` can't be re-run by React's dev-mode
    // double-invoke of the updater.
    let i = 0;
    const next = rows.map((r) => ({
      ...r,
      raw: String(r.key === ME_KEY ? mine : theirs[i++]),
    }));
    setMethod("EXACT");
    setRows(next);
  };

  /** Pushes whatever is unassigned onto my share — the one-tap way to balance. */
  const absorbRemainder = () => {
    setMethod("EXACT");
    setRows((prev) =>
      prev.map((r) =>
        r.key === ME_KEY
          ? { ...r, raw: String(sumShares([parseAmount(r.raw), left])) }
          : r
      )
    );
  };

  const save = async () => {
    if (!canSave || saving) return;
    setSaving(true);
    try {
      await saveSplit(
        txId,
        myShare,
        others.map((r) => ({
          personId: r.personId,
          name: r.name,
          amount: parseAmount(r.raw),
        }))
      );
      bumpRefresh();
      haptics.confirm();
      toast({
        message: `Split with ${others.length} ${others.length === 1 ? "person" : "people"} · your share ${formatAmount(myShare)}`,
        type: "success",
      });
      router.back();
    } catch {
      toast({ message: "Couldn’t save the split. Try again.", type: "error" });
    } finally {
      setSaving(false);
    }
  };

  const confirmRemove = () => {
    Alert.alert(
      "Remove split?",
      "The full amount counts as yours again, and any settle history for it is discarded.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Remove",
          style: "destructive",
          onPress: async () => {
            await removeSplit(txId);
            bumpRefresh();
            haptics.reject();
            toast({ message: "Split removed", type: "info" });
            router.back();
          },
        },
      ]
    );
  };

  if (loading) {
    return (
      <View style={[styles.loading, { backgroundColor: colors.bg }]}>
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  }

  const editable = method === "EXACT";

  return (
    <View style={[styles.root, { backgroundColor: colors.bg, paddingTop: insets.top }]}>
      <View style={styles.header}>
        <PressScale accessibilityLabel="Close" hitSlop={10} onPress={() => router.back()} haptic={null}>
          <AppIcon name="X" size={24} color={colors.text} />
        </PressScale>
        <View style={styles.headerMid}>
          <Text style={[typography.headline, tabularNums, { color: colors.text }]}>
            Split {formatAmount(total)}
          </Text>
          <Text style={[typography.footnote, { color: colors.textSecondary }]} numberOfLines={1}>
            {displayMerchant(txLabel)}
          </Text>
        </View>
        <PressScale
          accessibilityRole="button"
          accessibilityLabel="Save split"
          hitSlop={10}
          disabled={!canSave || saving}
          onPress={save}
          haptic={null}
          style={[styles.savePill, { backgroundColor: canSave ? colors.accent : colors.surfaceHigh }]}
        >
          <Text style={[typography.bodyStrong, { color: canSave ? colors.onAccent : colors.textTertiary }]}>
            Save
          </Text>
        </PressScale>
      </View>

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <SegmentedControl<SplitMethod>
          segments={[
            { label: "Equally", value: "EQUAL" },
            { label: "Exact", value: "EXACT" },
          ]}
          value={method}
          onChange={setMethodAndSync}
        />

        <ListGroup>
          {rows.map((row) => {
            const isMe = row.key === ME_KEY;
            return (
              <ListRow
                key={row.key}
                leading={
                  isMe ? (
                    <View style={[styles.me, { backgroundColor: colors.accentSoft }]}>
                      <AppIcon name="User" size={20} color={colors.accent} weight="bold" />
                    </View>
                  ) : (
                    <Avatar name={row.name} />
                  )
                }
                title={row.name}
                subtitle={row.settled > 0 ? `Paid back ${formatAmount(row.settled)}` : undefined}
                trailing={
                  <View style={styles.trailing}>
                    <View
                      style={[
                        styles.amountBox,
                        { backgroundColor: editable ? colors.surfaceHigh : "transparent" },
                      ]}
                    >
                      <Text style={[typography.body, { color: colors.textSecondary }]}>{RUPEE}</Text>
                      <TextInput
                        value={row.raw}
                        onChangeText={(t) => editShare(row.key, t)}
                        editable={editable}
                        keyboardType="decimal-pad"
                        cursorColor={colors.accent}
                        selectionColor={colors.accent}
                        accessibilityLabel={`${row.name} share`}
                        style={[typography.headline, tabularNums, styles.amountInput, { color: colors.text }]}
                      />
                    </View>
                    {row.personId ? (
                      <PressScale
                        accessibilityRole="button"
                        accessibilityLabel={`Remove ${row.name}`}
                        hitSlop={10}
                        onPress={() => confirmRemovePerson(row)}
                        haptic={null}
                      >
                        <AppIcon name="X" size={18} color={colors.textTertiary} />
                      </PressScale>
                    ) : (
                      <View style={styles.removeSpacer} />
                    )}
                  </View>
                }
              />
            );
          })}
          <ListRow
            icon="UserPlus"
            onPress={() => setPickerOpen(true)}
            accessibilityLabel={others.length ? "Add or remove people" : "Add people"}
          >
            <View style={styles.me}>
              <AppIcon name="UserPlus" size={22} color={colors.accent} />
            </View>
            <Text style={[typography.bodyStrong, { color: colors.accent }]}>
              {others.length ? "Add or remove people" : "Add people"}
            </Text>
          </ListRow>
        </ListGroup>

        {/* Neutral unless something is wrong. Only a shortfall can be absorbed:
            absorbing an overshoot would push your own share negative. */}
        <View style={styles.remainder}>
          {balanced ? (
            <>
              <AppIcon name="Check" size={16} color={colors.textTertiary} weight="bold" />
              <Text style={[typography.footnote, { color: colors.textTertiary }]}>
                All {formatAmount(total)} assigned
              </Text>
            </>
          ) : left > 0 ? (
            <>
              <Text style={[typography.footnote, tabularNums, { color: colors.textSecondary }]}>
                {formatAmount(left)} unassigned ·
              </Text>
              <PressScale accessibilityRole="button" onPress={absorbRemainder} hitSlop={8}>
                <Text style={[typography.footnote, styles.link, { color: colors.accent }]}>
                  Give it to me
                </Text>
              </PressScale>
            </>
          ) : (
            <>
              <AppIcon name="Warning" size={16} color={colors.caution} />
              <Text style={[typography.footnote, tabularNums, { color: colors.caution }]}>
                {formatAmount(-left)} over the total
              </Text>
            </>
          )}
        </View>

        <View style={styles.textActions}>
          {others.length ? (
            <PressScale accessibilityRole="button" onPress={zeroMyShare} style={styles.textBtn}>
              <AppIcon name="Gift" size={18} color={colors.accent} />
              <Text style={[typography.bodyStrong, { color: colors.accent }]}>I paid for them entirely</Text>
            </PressScale>
          ) : null}
          {wasSplit ? (
            <PressScale accessibilityRole="button" onPress={confirmRemove} haptic={null} style={styles.textBtn}>
              <Text style={[typography.bodyStrong, { color: colors.negative }]}>Remove split</Text>
            </PressScale>
          ) : null}
        </View>

        <Text style={[typography.footnote, styles.hint, { color: colors.textTertiary }]}>
          Your ledger still shows the full {formatAmount(total)}. Only your share counts toward spending.
        </Text>
      </ScrollView>

      <PersonPickerSheet
        visible={pickerOpen}
        onClose={() => setPickerOpen(false)}
        selectedIds={others.map((r) => r.personId!)}
        onToggle={togglePerson}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  loading: { flex: 1, alignItems: "center", justifyContent: "center" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingHorizontal: 20,
    paddingVertical: 10,
  },
  headerMid: { flex: 1, alignItems: "center" },
  savePill: { paddingHorizontal: 18, paddingVertical: 8, borderRadius: 999 },
  content: { paddingHorizontal: 20, paddingTop: 12, gap: 18, paddingBottom: 40 },
  me: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  trailing: { flexDirection: "row", alignItems: "center", gap: 10 },
  amountBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 6,
    minWidth: 96,
    justifyContent: "flex-end",
  },
  amountInput: { minWidth: 56, paddingVertical: 0, textAlign: "right" },
  removeSpacer: { width: 18 },
  remainder: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, minHeight: 24 },
  link: { fontWeight: "600" },
  textActions: { alignItems: "center", gap: 4 },
  textBtn: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 10, paddingHorizontal: 16 },
  hint: { textAlign: "center", paddingHorizontal: 12 },
});

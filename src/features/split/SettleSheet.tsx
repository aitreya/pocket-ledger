import { AppIcon } from "@/components/AppIcon";
import { PressScale } from "@/components/PressScale";
import { useEffect, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { Text, TextInput } from "@/components/Text";
import { BottomSheet, Button, useToast } from "@/components";
import {
  type CreditCandidate,
  listReimbursementCandidates,
  setReimbursement,
  settlePerson,
} from "@/dao/splits";
import { formatWhen } from "@/lib/date";
import { haptics } from "@/lib/haptics";
import { formatAmount, parseAmount, RUPEE, sanitizeAmountInput } from "@/lib/money";
import { toPaise } from "@/lib/split";
import { radius, tabularNums, useTheme } from "@/theme";

interface SettleSheetProps {
  visible: boolean;
  onClose: () => void;
  personId: string;
  personName: string;
  /** Total currently owed — prefills the amount and caps the "settle all" path. */
  outstanding: number;
  onSettled: () => void;
}

/**
 * Records a payback. Partial amounts are the point: the payment lands on open
 * split lines oldest-first, so owing ₹250 and receiving ₹200 leaves ₹50 open
 * rather than forcing an all-or-nothing choice.
 *
 * The optional credit picker is what keeps the totals honest. When a friend UPIs
 * you back, that arrives as a CREDIT in the ledger and would count as income —
 * money that was never yours. Pointing at it here flags it as a reimbursement so
 * it stops inflating the month.
 */
export function SettleSheet({
  visible,
  onClose,
  personId,
  personName,
  outstanding,
  onSettled,
}: SettleSheetProps) {
  const { colors } = useTheme();
  const toast = useToast();
  const [raw, setRaw] = useState("");
  const [candidates, setCandidates] = useState<CreditCandidate[]>([]);
  const [creditId, setCreditId] = useState<string | null>(null);
  const [showCredits, setShowCredits] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setRaw(String(outstanding));
    setCreditId(null);
    setShowCredits(false);
    listReimbursementCandidates().then(setCandidates);
  }, [visible, outstanding]);

  const amount = parseAmount(raw);
  const over = toPaise(amount) > toPaise(outstanding);
  const canSettle = toPaise(amount) > 0 && !busy;

  const submit = async () => {
    if (!canSettle) return;
    setBusy(true);
    try {
      const { leftover } = await settlePerson(personId, amount);
      if (creditId) await setReimbursement(creditId, true);
      haptics.success();
      const settled = amount - leftover;
      toast({
        message:
          leftover > 0
            ? `Settled ${formatAmount(settled)}. The other ${formatAmount(leftover)} was more than ${personName} owed.`
            : `${personName} settled ${formatAmount(settled)}`,
        type: leftover > 0 ? "info" : "success",
      });
      onSettled();
      onClose();
    } catch {
      toast({ message: "Couldn’t record the settlement.", type: "error" });
    } finally {
      setBusy(false);
    }
  };

  const selectedCredit = candidates.find((c) => c.id === creditId) ?? null;

  return (
    <BottomSheet visible={visible} onClose={onClose} title={`Settle with ${personName}`}>
      <View style={styles.body}>
        <Text style={[styles.owed, { color: colors.textSecondary }]}>
          Owes you {formatAmount(outstanding)}
        </Text>

        <View style={[styles.amountBox, { backgroundColor: colors.surfaceHigh }]}>
          <Text style={[styles.rupee, { color: colors.textSecondary }]}>{RUPEE}</Text>
          <TextInput
            value={raw}
            onChangeText={(t) => setRaw(sanitizeAmountInput(t))}
            keyboardType="decimal-pad"
            accessibilityLabel="Amount received"
            style={[styles.amountInput, tabularNums, { color: colors.text }]}
          />
        </View>

        {over ? (
          <Text style={[styles.warn, { color: colors.caution }]}>
            That's more than they owe. Only {formatAmount(outstanding)} will be applied.
          </Text>
        ) : (
          <Text style={[styles.hint, { color: colors.textSecondary }]}>
            Applied to their oldest unsettled splits first.
          </Text>
        )}

        <PressScale
          accessibilityRole="button"
          onPress={() => setShowCredits((v) => !v)}
          style={styles.disclosure}
        >
          <AppIcon
            name={showCredits ? "chevron-down" : "chevron-forward"}
            size={16}
            color={colors.textSecondary}
          />
          <Text style={[styles.disclosureText, { color: colors.text }]}>
            {selectedCredit
              ? `Linked to ${formatAmount(selectedCredit.amount)} credit`
              : "Did this land in your account?"}
          </Text>
        </PressScale>

        {showCredits ? (
          <View style={styles.credits}>
            <Text style={[styles.hint, { color: colors.textSecondary }]}>
              Pick the matching credit so it isn't counted as income.
            </Text>
            {candidates.length === 0 ? (
              <Text style={[styles.hint, { color: colors.textSecondary }]}>
                No recent credits to link.
              </Text>
            ) : (
              <ScrollView style={styles.creditList} keyboardShouldPersistTaps="handled">
                {candidates.map((c) => {
                  const selected = c.id === creditId;
                  return (
                    <PressScale
                      key={c.id}
                      accessibilityRole="radio"
                      accessibilityState={{ selected }}
                      onPress={() => setCreditId(selected ? null : c.id)}
                      style={({ pressed }) => [
                        styles.creditRow,
                        { borderBottomColor: colors.separator },
                        pressed ? { backgroundColor: colors.surfaceHigh } : null,
                      ]}
                    >
                      <AppIcon
                        name={selected ? "radio-button-on" : "radio-button-off"}
                        size={20}
                        color={selected ? colors.accent : colors.textSecondary}
                      />
                      <View style={styles.creditText}>
                        <Text
                          style={[styles.creditNote, { color: colors.text }]}
                          numberOfLines={1}
                        >
                          {c.note?.trim() || "Credit"}
                        </Text>
                        <Text style={[styles.creditWhen, { color: colors.textSecondary }]}>
                          {formatWhen(c.timestamp)}
                        </Text>
                      </View>
                      <Text
                        style={[styles.creditAmount, tabularNums, { color: colors.positive }]}
                      >
                        {formatAmount(c.amount)}
                      </Text>
                    </PressScale>
                  );
                })}
              </ScrollView>
            )}
          </View>
        ) : null}

        <Button
          label={`Settle ${formatAmount(Math.min(amount, outstanding))}`}
          onPress={submit}
          disabled={!canSettle}
          loading={busy}
          fullWidth
        />
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: 10, paddingBottom: 8 },
  owed: { fontSize: 14, fontWeight: "600" },
  amountBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderRadius: radius.input,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  rupee: { fontSize: 20, fontWeight: "700" },
  amountInput: { flex: 1, fontSize: 26, fontWeight: "700", paddingVertical: 0 },
  hint: { fontSize: 13, lineHeight: 18 },
  warn: { fontSize: 13, lineHeight: 18, fontWeight: "600" },
  disclosure: { flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 6 },
  disclosureText: { fontSize: 14, fontWeight: "600", flexShrink: 1 },
  credits: { gap: 6 },
  creditList: { maxHeight: 200 },
  creditRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  creditText: { flex: 1, gap: 2 },
  creditNote: { fontSize: 15, fontWeight: "500" },
  creditWhen: { fontSize: 12, fontWeight: "500" },
  creditAmount: { fontSize: 15, fontWeight: "700" },
});

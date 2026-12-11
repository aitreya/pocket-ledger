import { useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Alert, ScrollView, StyleSheet, View } from "react-native";
import { Text, TextInput } from "@/components/Text";
import { BottomSheet, Button, Chip, EmptyState, FAB, FAB_CLEARANCE, ListGroup, ListRow, Screen, useToast } from "@/components";
import {
  type AccountWithCount,
  createAccount,
  deleteAccount,
  listAccounts,
  updateAccount,
} from "@/dao/accounts";
import { ACCOUNT_TYPES, accountDisplayName, accountTypeLabel } from "@/lib/account";
import { useLedgerStore } from "@/store/ledgerStore";
import { radius, useTheme } from "@/theme";
import type { AccountType } from "@/types";

export function AccountsPane() {
  const { colors } = useTheme();
  const router = useRouter();
  const toast = useToast();
  const refreshKey = useLedgerStore((s) => s.refreshKey);

  const [accounts, setAccounts] = useState<AccountWithCount[]>([]);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<AccountWithCount | null>(null);
  const [bank, setBank] = useState("");
  const [last4, setLast4] = useState("");
  const [type, setType] = useState<AccountType | null>(null);
  const [label, setLabel] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => setAccounts(await listAccounts()), []);
  useEffect(() => {
    load();
  }, [load, refreshKey]);

  const openCreate = () => {
    setEditing(null);
    setBank("");
    setLast4("");
    setType(null);
    setLabel("");
    setEditorOpen(true);
  };

  const openEdit = (a: AccountWithCount) => {
    setEditing(a);
    setBank(a.bank);
    setLast4(a.last4);
    setType(a.type);
    setLabel(a.label ?? "");
    setEditorOpen(true);
  };

  const viewTransactions = (id: string) => {
    router.push({ pathname: "/ledger", params: { accountId: id } });
  };

  const save = async () => {
    if (busy) return;
    if (!editing && (!bank.trim() || !last4.trim())) return;
    setBusy(true);
    try {
      if (editing) {
        await updateAccount(editing.id, { type, label: label.trim() || null });
      } else {
        await createAccount({ bank: bank.trim(), last4: last4.trim(), type, label: label.trim() || null });
      }
      await load();
      setEditorOpen(false);
    } catch {
      toast({ message: "Couldn’t save the account.", type: "error" });
    } finally {
      setBusy(false);
    }
  };

  const doDelete = () => {
    if (!editing) return;
    const a = editing;
    setEditorOpen(false);
    Alert.alert(
      `Delete ${accountDisplayName(a)}?`,
      a.txCount > 0
        ? `${a.txCount} transaction${a.txCount > 1 ? "s" : ""} will stay but lose this account.`
        : "",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            await deleteAccount(a.id);
            await load();
          },
        },
      ]
    );
  };

  return (
    <Screen edges={[]}>
      {accounts.length === 0 ? (
        <View style={styles.emptyWrap}>
          <EmptyState
            emoji="🏦"
            title="No accounts yet"
            subtitle="Accounts show up from bank messages, or add one yourself."
            ctaLabel="Add account"
            onCta={openCreate}
          />
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.content}>
          <ListGroup footer="Tap an account to set its type, rename it or see its transactions.">
          {accounts.map((a) => (
            <ListRow
              key={a.id}
              icon="CreditCard"
              title={accountDisplayName(a)}
              subtitle={
                (accountTypeLabel(a.type) ?? "No type set") +
                " · " +
                a.txCount +
                " txn" +
                (a.txCount === 1 ? "" : "s")
              }
              onPress={() => openEdit(a)}
              chevron
            />
          ))}
          </ListGroup>
        </ScrollView>
      )}

      <FAB onPress={openCreate} accessibilityLabel="Add account" />

      <BottomSheet
        visible={editorOpen}
        onClose={() => setEditorOpen(false)}
        title={editing ? "Edit account" : "New account"}
      >
        <View style={styles.editor}>
          {editing ? (
            <Text style={[styles.editorHeader, { color: colors.text }]}>
              {editing.bank} ••{editing.last4}
            </Text>
          ) : (
            <>
              <TextInput
                value={bank}
                onChangeText={setBank}
                placeholder="Bank (e.g. HDFC Bank)"
                placeholderTextColor={colors.textSecondary}
                style={[styles.input, { color: colors.text, backgroundColor: colors.surfaceHigh }]}
              />
              <TextInput
                value={last4}
                onChangeText={setLast4}
                placeholder="Last 4 digits"
                placeholderTextColor={colors.textSecondary}
                keyboardType="number-pad"
                maxLength={4}
                style={[styles.input, { color: colors.text, backgroundColor: colors.surfaceHigh }]}
              />
            </>
          )}

          <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Type</Text>
          <View style={styles.chips}>
            {ACCOUNT_TYPES.map((t) => (
              <Chip
                key={t.value}
                label={t.label}
                selected={type === t.value}
                onPress={() => setType(type === t.value ? null : t.value)}
              />
            ))}
          </View>

          <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Nickname (optional)</Text>
          <TextInput
            value={label}
            onChangeText={setLabel}
            placeholder="e.g. Salary account"
            placeholderTextColor={colors.textSecondary}
            style={[styles.input, { color: colors.text, backgroundColor: colors.surfaceHigh }]}
          />

          <Button
            label={editing ? "Save changes" : "Create account"}
            onPress={save}
            loading={busy}
            disabled={!editing && (!bank.trim() || !last4.trim())}
          />
          {editing ? (
            <>
              <Button
                label="View transactions"
                variant="secondary"
                icon="receipt-outline"
                onPress={() => {
                  setEditorOpen(false);
                  viewTransactions(editing.id);
                }}
              />
              <Button label="Delete account" variant="ghost" onPress={doDelete} />
            </>
          ) : null}
        </View>
      </BottomSheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 8, paddingBottom: FAB_CLEARANCE },
  emptyWrap: { flex: 1, justifyContent: "center" },
  editor: { gap: 10, paddingBottom: 8 },
  editorHeader: { fontSize: 16, fontWeight: "700" },
  fieldLabel: { fontSize: 13, fontWeight: "600", marginTop: 2 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  input: { borderRadius: radius.input, paddingHorizontal: 12, paddingVertical: 12, fontSize: 16 },
});

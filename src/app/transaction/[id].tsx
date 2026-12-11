import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, Keyboard, ScrollView, StyleSheet, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AmountKeypad } from "@/components/AmountKeypad";
import { AppIcon } from "@/components/AppIcon";
import { Text, TextInput } from "@/components/Text";
import {
  AccountPickerSheet,
  CategoryIcon,
  CategoryPickerSheet,
  DateTimeField,
  Disclosure,
  ListGroup,
  ListRow,
  PressScale,
  ProfilePickerSheet,
  SegmentedControl,
  TagInput,
  useToast,
} from "@/components";
import { listAccounts } from "@/dao/accounts";
import { getRawMessage, parsedFromMessage } from "@/dao/rawMessages";
import { updateRoute } from "@/dao/merchantRoutes";
import { findOrCreateTag } from "@/dao/tags";
import {
  createTransaction,
  deleteTransaction,
  getTransaction,
  updateTransaction,
} from "@/dao/transactions";
import { categorize } from "@/ingestion/categorizer";
import { accountDisplayName } from "@/lib/account";
import { haptics } from "@/lib/haptics";
import { formatAmount, groupAmountInput, parseAmount, RUPEE } from "@/lib/money";
import { displayMerchant } from "@/lib/merchantName";
import { toPaise } from "@/lib/split";
import { useLedgerStore } from "@/store/ledgerStore";
import { useMetaStore } from "@/store/metaStore";
import { tabularNums, typography, useTheme } from "@/theme";
import type { Account, TransactionInput, TxType } from "@/types";

/** "123456.5" → "1,23,456.5" (Indian grouping, keeps what was typed after the dot). */

/** Blinking accent caret shown after the amount while the keypad is open. */
function Caret({ color, height }: { color: string; height: number }) {
  const o = useSharedValue(1);
  useEffect(() => {
    o.value = withRepeat(
      withSequence(withTiming(1, { duration: 500 }), withTiming(0, { duration: 450 })),
      -1
    );
  }, [o]);
  const style = useAnimatedStyle(() => ({ opacity: o.value }));
  return <Animated.View style={[{ width: 3, height, borderRadius: 2, backgroundColor: color, marginLeft: 3 }, style]} />;
}

// Remembered across modal opens within a session (spec: last-used category default).
let lastCategoryId: string | null = null;

function rawFromNumber(n: number): string {
  return String(n);
}

export default function TransactionModal() {
  const params = useLocalSearchParams<{ id: string }>();
  const id = params.id;
  const isEdit = id !== "new";
  const router = useRouter();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();

  const categories = useMetaStore((s) => s.categories);
  const profiles = useMetaStore((s) => s.profiles);
  const reloadTags = useMetaStore((s) => s.reloadTags);
  const currentProfileId = useLedgerStore((s) => s.profileId);
  const bumpRefresh = useLedgerStore((s) => s.bumpRefresh);

  const [loading, setLoading] = useState(isEdit);
  const [amountRaw, setAmountRaw] = useState("");
  const [type, setType] = useState<TxType>("DEBIT");
  const [categoryId, setCategoryId] = useState<string | null>(lastCategoryId);
  const [tagNames, setTagNames] = useState<string[]>([]);
  const [timestamp, setTimestamp] = useState<number>(Date.now());
  const [note, setNote] = useState("");
  const [excluded, setExcluded] = useState(false);
  const [reimbursement, setReimbursement] = useState(false);
  const [accountId, setAccountId] = useState<string | null>(null);
  const [profileId, setProfileId] = useState<string | null>(currentProfileId);
  // Split state is read-only here — the split editor owns it. Kept so changing
  // the amount can warn that the existing shares no longer add up.
  const [split, setSplit] = useState<{ myShare: number; count: number } | null>(
    null
  );
  const originalAmount = useRef<number | null>(null);

  const [accounts, setAccounts] = useState<Account[]>([]);
  const [catSheet, setCatSheet] = useState(false);
  const [accountSheet, setAccountSheet] = useState(false);
  const [profileSheet, setProfileSheet] = useState(false);
  const [saving, setSaving] = useState(false);
  const [rawSms, setRawSms] = useState<{ sender: string; body: string; isEmail: boolean } | null>(
    null
  );
  const [rawExpanded, setRawExpanded] = useState(false);
  // New entries open with the keypad up; edits open on the form.
  const [keypadOpen, setKeypadOpen] = useState(!isEdit);
  // The route (if any) that originally categorized this auto row — lets the user
  // fix the rule when they correct its category here.
  const [matchedRoute, setMatchedRoute] = useState<{
    id: string;
    categoryId: string | null;
    label: string;
  } | null>(null);
  const [updateRule, setUpdateRule] = useState(false);
  const editSnapshot = useRef<string | null>(null);

  useEffect(() => {
    listAccounts().then(setAccounts);
  }, []);

  useEffect(() => {
    if (!isEdit) return;
    let active = true;
    (async () => {
      const tx = await getTransaction(id);
      if (active && tx) {
        setAmountRaw(rawFromNumber(tx.amount));
        setType(tx.type);
        setCategoryId(tx.categoryId);
        setTagNames(tx.tags.map((t) => t.name));
        setTimestamp(tx.timestamp);
        // Bank titles arrive in capitals; show (and keep) them the way the Ledger shows them.
        setNote(displayMerchant(tx.note));
        setExcluded(tx.excluded);
        setReimbursement(tx.reimbursement);
        setAccountId(tx.accountId);
        setProfileId(tx.profileId);
        originalAmount.current = tx.amount;
        setSplit(
          tx.splitCount > 0 && tx.myShare !== null
            ? { myShare: tx.myShare, count: tx.splitCount }
            : null
        );
        editSnapshot.current = JSON.stringify({
          amountRaw: rawFromNumber(tx.amount),
          type: tx.type,
          categoryId: tx.categoryId,
          tagNames: tx.tags.map((t) => t.name),
          timestamp: tx.timestamp,
          note: displayMerchant(tx.note),
          excluded: tx.excluded,
          reimbursement: tx.reimbursement,
          accountId: tx.accountId,
          profileId: tx.profileId,
        });
        if (tx.source === "AUTO" && tx.rawMessageId) {
          const raw = await getRawMessage(tx.rawMessageId);
          if (active && raw) {
            setRawSms({ sender: raw.sender, body: raw.body, isEmail: raw.channel === "EMAIL" });
            const parsed = parsedFromMessage(raw);
            if (parsed) {
              const cat = await categorize(parsed);
              if (active && cat.routeId) {
                setMatchedRoute({
                  id: cat.routeId,
                  categoryId: cat.categoryId,
                  label: cat.displayName ?? cat.route?.pattern ?? "rule",
                });
              }
            }
          }
        }
      }
      if (active) setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [id, isEdit]);

  const amount = parseAmount(amountRaw);
  const canSave = amount > 0 && !!profileId;

  const category = categories.find((c) => c.id === categoryId) ?? null;
  const profile = profiles.find((p) => p.id === profileId) ?? null;
  const selectedAccount = accounts.find((a) => a.id === accountId) ?? null;
  const moreSummary = [
    tagNames.length ? `${tagNames.length} tag${tagNames.length > 1 ? "s" : ""}` : null,
    excluded ? "Excluded" : null,
    reimbursement ? "Payback" : null,
    rawSms ? (rawSms.isEmail ? "Email" : "SMS") : null,
  ]
    .filter(Boolean)
    .join(" · ");

  const isDirty = (() => {
    if (isEdit) {
      if (editSnapshot.current == null) return false;
      return (
        editSnapshot.current !==
        JSON.stringify({ amountRaw, type, categoryId, tagNames, timestamp, note, excluded, reimbursement, accountId, profileId })
      );
    }
    return (
      amountRaw !== "" ||
      tagNames.length > 0 ||
      note.trim() !== "" ||
      excluded ||
      reimbursement ||
      accountId !== null ||
      categoryId !== lastCategoryId
    );
  })();

  const close = () => {
    if (!isDirty) {
      router.back();
      return;
    }
    Alert.alert("Discard changes?", "Your edits won’t be saved.", [
      { text: "Keep editing", style: "cancel" },
      { text: "Discard", style: "destructive", onPress: () => router.back() },
    ]);
  };

  const amountChanged =
    isEdit &&
    originalAmount.current !== null &&
    toPaise(originalAmount.current) !== toPaise(amount);

  /**
   * Editing the amount leaves the saved shares no longer adding up to the total.
   * Rescaling them silently would quietly change what real people owe, so the
   * split is dropped instead — and only after asking.
   */
  const save = async (addAnother: boolean) => {
    if (!canSave || saving) return;
    if (split && amountChanged) {
      Alert.alert(
        "This transaction is split",
        `Its shares add up to the old amount, so saving clears the split with ${split.count} ${split.count === 1 ? "person" : "people"}. You can split it again afterwards.`,
        [
          { text: "Keep editing", style: "cancel" },
          {
            text: "Clear split & save",
            style: "destructive",
            onPress: () => commit(addAnother, true),
          },
        ]
      );
      return;
    }
    await commit(addAnother, false);
  };

  const commit = async (addAnother: boolean, clearSplit: boolean) => {
    setSaving(true);
    const input: TransactionInput = {
      profileId: profileId!,
      categoryId,
      amount,
      type,
      timestamp,
      note: note.trim() || null,
      tagNames,
      excluded,
      accountId,
      reimbursement,
    };
    try {
      if (isEdit) await updateTransaction(id, input, { clearSplit });
      else await createTransaction(input);
      // Opt-in: re-point the rule that mis-categorized this auto row.
      if (isEdit && updateRule && matchedRoute) {
        const tagIds: string[] = [];
        for (const n of tagNames) tagIds.push((await findOrCreateTag(n)).id);
        await updateRoute(matchedRoute.id, { categoryId, tagIds });
      }
      lastCategoryId = categoryId;
      await reloadTags();
      bumpRefresh();
      haptics.confirm();
      if (addAnother && !isEdit) {
        setAmountRaw("");
        setNote("");
        setTagNames([]);
        setExcluded(false);
        setReimbursement(false);
        setTimestamp(Date.now());
        setKeypadOpen(true);
        toast({ message: `Added ${formatAmount(amount)}`, type: "success", duration: 1500 });
      } else {
        router.back();
        if (!isEdit) {
          toast({
            message: `Added ${formatAmount(amount)}`,
            type: "success",
            actionLabel: "Add another",
            onAction: () => router.push({ pathname: "/transaction/[id]", params: { id: "new" } }),
          });
        }
      }
    } catch {
      toast({ message: "Couldn’t save. Please try again.", type: "error" });
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = () => {
    const what = note.trim() ? ` at ${displayMerchant(note.trim())}` : "";
    Alert.alert(`Delete ${formatAmount(amount)}${what}?`, "This can’t be undone.", [
      { text: "Keep", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          await deleteTransaction(id);
          bumpRefresh();
          haptics.reject();
          router.back();
        },
      },
    ]);
  };

  if (loading) {
    return (
      <View style={[styles.loading, { backgroundColor: colors.bg }]}>
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  }

  const openSheet = (open: (v: boolean) => void) => {
    Keyboard.dismiss();
    setKeypadOpen(false);
    open(true);
  };
  const amountText = amountRaw === "" ? "0" : groupAmountInput(amountRaw);
  const amountSize = amountText.length > 10 ? 40 : amountText.length > 7 ? 48 : 56;
  const amountTint =
    amount <= 0 ? colors.textTertiary : type === "CREDIT" ? colors.positive : colors.text;

  return (
    <View style={[styles.root, { backgroundColor: colors.bg, paddingTop: insets.top }]}>
      <View style={styles.header}>
        <PressScale accessibilityLabel="Close" hitSlop={10} onPress={close} haptic={null}>
          <AppIcon name="X" size={24} color={colors.text} />
        </PressScale>
        <Text style={[typography.headline, { color: colors.text }]}>
          {isEdit ? "Edit" : "Add"}
        </Text>
        <PressScale
          accessibilityRole="button"
          accessibilityLabel="Save"
          accessibilityHint={isEdit ? undefined : "Long-press to save and add another"}
          hitSlop={10}
          disabled={!canSave || saving}
          onPress={() => save(false)}
          onLongPress={
            isEdit
              ? undefined
              : () => {
                  haptics.longPress();
                  save(true);
                }
          }
          haptic={null}
          style={[styles.savePill, { backgroundColor: canSave ? colors.accent : colors.surfaceHigh }]}
        >
          <Text
            style={[
              typography.bodyStrong,
              { color: canSave ? colors.onAccent : colors.textTertiary },
            ]}
          >
            Save
          </Text>
        </PressScale>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        <SegmentedControl<TxType>
          segments={[
            { label: "Spent", value: "DEBIT" },
            { label: "Received", value: "CREDIT" },
          ]}
          value={type}
          onChange={(t) => {
            setType(t);
            // The payback toggle only exists for credits; leaving the flag set
            // on a debit would drop it from totals with no visible reason.
            if (t === "DEBIT") setReimbursement(false);
          }}
        />

        <PressScale
          accessibilityRole="button"
          accessibilityLabel={`Amount ${amountText}. Tap to edit`}
          onPress={() => {
            Keyboard.dismiss();
            setKeypadOpen(true);
          }}
          haptic={null}
          scaleTo={0.98}
          style={styles.amountRow}
        >
          <Text style={[styles.rupee, { color: amountTint, fontSize: amountSize * 0.62 }]}>
            {RUPEE}
          </Text>
          <Text
            numberOfLines={1}
            style={[
              styles.amount,
              tabularNums,
              { color: amountTint, fontSize: amountSize, lineHeight: amountSize * 1.15 },
            ]}
          >
            {amountText}
          </Text>
          {keypadOpen ? <Caret color={colors.accent} height={amountSize * 0.8} /> : null}
        </PressScale>

        <PressScale
          accessibilityRole="button"
          accessibilityLabel={`Category: ${category?.name ?? "None"}`}
          onPress={() => openSheet(setCatSheet)}
          style={[styles.catChip, { backgroundColor: colors.surface }]}
        >
          {category ? (
            <CategoryIcon color={category.color} icon={category.icon} size={26} />
          ) : (
            <AppIcon name="Tag" size={18} color={colors.textSecondary} />
          )}
          <Text
            style={[typography.bodyStrong, { color: category ? colors.text : colors.textSecondary }]}
            numberOfLines={1}
          >
            {category?.name ?? "Add category"}
          </Text>
          <AppIcon name="CaretDown" size={14} color={colors.textTertiary} />
        </PressScale>

        <ListGroup>
          <ListRow icon="Note">
            <AppIcon name="Note" size={22} color={colors.textSecondary} />
            <TextInput
              value={note}
              onChangeText={setNote}
              onFocus={() => setKeypadOpen(false)}
              placeholder="Add a title"
              placeholderTextColor={colors.textTertiary}
              cursorColor={colors.accent}
              selectionColor={colors.accent}
              accessibilityLabel="Title"
              style={[typography.body, styles.titleInput, { color: colors.text }]}
            />
          </ListRow>
          <DateTimeField row value={timestamp} onChange={setTimestamp} />
          <ListRow
            icon="Wallet"
            title="Account"
            value={selectedAccount ? accountDisplayName(selectedAccount) : "None"}
            chevron
            onPress={() => openSheet(setAccountSheet)}
          />
          {profiles.length > 1 ? (
            <ListRow
              icon="UserCircle"
              title="Profile"
              value={profile?.name ?? "Select"}
              chevron
              onPress={() => openSheet(setProfileSheet)}
            />
          ) : null}
          {isEdit ? (
            <ListRow
              icon="Users"
              title="Split"
              value={
                split
                  ? `You ${formatAmount(split.myShare)} · ${split.count + 1} people`
                  : "Not split"
              }
              chevron
              onPress={() => {
                Keyboard.dismiss();
                router.push({ pathname: "/split/[txId]", params: { txId: id } });
              }}
            />
          ) : null}
        </ListGroup>

        {matchedRoute && categoryId !== matchedRoute.categoryId ? (
          <ListGroup footer={`Future “${matchedRoute.label}” transactions will use this category.`}>
            <ListRow
              icon="GitBranch"
              title="Update the rule too"
              switchValue={updateRule}
              onSwitchChange={setUpdateRule}
            />
          </ListGroup>
        ) : null}

        <Disclosure label="More" summary={moreSummary}>
          <View style={styles.moreBody}>
            <ListGroup>
              <ListRow icon="Tag">
                <AppIcon name="Tag" size={22} color={colors.textSecondary} />
                <View style={styles.tags}>
                  <TagInput bare value={tagNames} onChange={setTagNames} />
                </View>
              </ListRow>
              <ListRow
                icon="Prohibit"
                title="Exclude from totals"
                subtitle="Stays in the ledger, left out of spend."
                switchValue={excluded}
                onSwitchChange={setExcluded}
              />
              {type === "CREDIT" ? (
                <ListRow
                  icon="HandCoins"
                  title="Someone paying me back"
                  subtitle="Not income, so it isn’t counted."
                  switchValue={reimbursement}
                  onSwitchChange={setReimbursement}
                />
              ) : null}
            </ListGroup>

            {rawSms ? (
              <PressScale
                accessibilityRole="button"
                accessibilityState={{ expanded: rawExpanded }}
                onPress={() => setRawExpanded((v) => !v)}
                scaleTo={0.99}
                style={[styles.rawBox, { backgroundColor: colors.surface }]}
              >
                <View style={styles.rawHeader}>
                  <AppIcon name="Envelope" size={18} color={colors.textSecondary} />
                  <Text
                    style={[typography.footnote, styles.rawTitle, { color: colors.textSecondary }]}
                    numberOfLines={1}
                  >
                    Original {rawSms.isEmail ? "email" : "SMS"} · {rawSms.sender}
                  </Text>
                  <AppIcon
                    name={rawExpanded ? "CaretUp" : "CaretDown"}
                    size={14}
                    color={colors.textTertiary}
                  />
                </View>
                {rawExpanded ? (
                  <Text style={[typography.footnote, { color: colors.text }]} selectable>
                    {rawSms.body}
                  </Text>
                ) : null}
              </PressScale>
            ) : null}
          </View>
        </Disclosure>

        {isEdit ? (
          <PressScale
            accessibilityRole="button"
            onPress={confirmDelete}
            haptic={null}
            style={styles.delete}
          >
            <Text style={[typography.bodyStrong, { color: colors.negative }]}>
              Delete transaction
            </Text>
          </PressScale>
        ) : null}
      </ScrollView>

      {keypadOpen ? (
        <AmountKeypad
          value={amountRaw}
          onChange={setAmountRaw}
          onDone={() => setKeypadOpen(false)}
        />
      ) : null}

      <CategoryPickerSheet
        visible={catSheet}
        onClose={() => setCatSheet(false)}
        selectedId={categoryId}
        onSelect={setCategoryId}
        firstOption={{ label: "No category" }}
        allowCreate
      />
      <ProfilePickerSheet
        visible={profileSheet}
        onClose={() => setProfileSheet(false)}
        selectedId={profileId}
        onSelect={setProfileId}
      />
      <AccountPickerSheet
        visible={accountSheet}
        onClose={() => setAccountSheet(false)}
        accounts={accounts}
        selectedId={accountId}
        onSelect={setAccountId}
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
    paddingHorizontal: 20,
    paddingVertical: 10,
  },
  savePill: { paddingHorizontal: 18, paddingVertical: 8, borderRadius: 999 },
  scroll: { flex: 1 },
  scrollContent: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 32, gap: 18 },
  amountRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingTop: 20,
    paddingBottom: 4,
  },
  rupee: { fontWeight: "500", marginRight: 4 },
  amount: { fontWeight: "700", letterSpacing: -1.5 },
  catChip: {
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingLeft: 8,
    paddingRight: 14,
    paddingVertical: 7,
    borderRadius: 999,
    minHeight: 42,
    maxWidth: "80%",
  },
  titleInput: { flex: 1, paddingVertical: 0 },
  tags: { flex: 1 },
  moreBody: { gap: 14 },
  rawBox: { borderRadius: 16, padding: 14, gap: 10 },
  rawHeader: { flexDirection: "row", alignItems: "center", gap: 8 },
  rawTitle: { flex: 1 },
  delete: { alignSelf: "center", paddingVertical: 12, paddingHorizontal: 20 },
});

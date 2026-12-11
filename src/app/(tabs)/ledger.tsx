import { AppIcon } from "@/components/AppIcon";
import { format } from "date-fns";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Alert, Pressable, ScrollView, SectionList, StyleSheet, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import { TextInput } from "@/components/Text";
import {
  LargeTitle,
  Chip,
  DayHeader,
  EmptyState,
  FAB,
  FAB_CLEARANCE,
  useFabScroll,
  MonthPickerSheet,
  MonthSwitcher,
  Screen,
  TxRow,
  useToast,
} from "@/components";
import { listAccounts } from "@/dao/accounts";
import { getRawMessage, parsedFromMessage } from "@/dao/rawMessages";
import {
  createTransaction,
  deleteTransaction,
  fetchTransactionsWithTags,
  setTransactionExcluded,
  type FetchTxOptions,
} from "@/dao/transactions";
import {
  MapMerchantSheet,
  type MapTarget,
} from "@/features/merchant-map/MapMerchantSheet";
import { ActionSheet } from "@/components/ActionSheet";
import { LedgerFilterSheet } from "@/features/ledger/LedgerFilterSheet";
import { normalizeMerchantName } from "@/ingestion/rules/normalize";
import { displayMerchant } from "@/lib/merchantName";
import { formatAmount } from "@/lib/money";
import { accountDisplayName } from "@/lib/account";
import { dayHeaderLabel, dayKey, formatWhen, monthBounds } from "@/lib/date";
import { haptics } from "@/lib/haptics";
import { useLedgerStore } from "@/store/ledgerStore";
import { useMetaStore } from "@/store/metaStore";
import { useTheme } from "@/theme";
import type { Account, TransactionWithTags, TxType } from "@/types";

const PAGE_SIZE = 50;
type TypeFilter = "ALL" | TxType;

export default function LedgerScreen() {
  const fab = useFabScroll();
  const { colors } = useTheme();
  const router = useRouter();
  const toast = useToast();
  const params = useLocalSearchParams<{
    categoryId?: string;
    type?: string;
    accountId?: string;
  }>();

  const profileId = useLedgerStore((s) => s.profileId);
  const month = useLedgerStore((s) => s.month);
  const refreshKey = useLedgerStore((s) => s.refreshKey);
  const setMonth = useLedgerStore((s) => s.setMonth);
  const stepMonth = useLedgerStore((s) => s.stepMonth);
  const bumpRefresh = useLedgerStore((s) => s.bumpRefresh);
  const categories = useMetaStore((s) => s.categories);
  const tags = useMetaStore((s) => s.tags);

  const [items, setItems] = useState<TransactionWithTags[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);

  const [typeFilter, setTypeFilter] = useState<TypeFilter>("ALL");
  const [categoryFilter, setCategoryFilter] = useState<string | null>(null);
  const [accountFilter, setAccountFilter] = useState<string | null>(null);
  const [tagFilter, setTagFilter] = useState<string | null>(null);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [actionTx, setActionTx] = useState<TransactionWithTags | null>(null);
  const [filterSheet, setFilterSheet] = useState(false);
  const [monthSheet, setMonthSheet] = useState(false);
  const [mapTarget, setMapTarget] = useState<MapTarget | null>(null);

  // Deep link from the dashboard (category) or Accounts screen (account).
  useEffect(() => {
    if (params.categoryId) setCategoryFilter(params.categoryId);
    if (params.accountId) setAccountFilter(params.accountId);
    if (params.type === "DEBIT" || params.type === "CREDIT") {
      setTypeFilter(params.type);
    }
  }, [params.categoryId, params.accountId, params.type]);

  useEffect(() => {
    listAccounts().then(setAccounts);
  }, [refreshKey]);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => clearTimeout(t);
  }, [search]);

  const bounds = useMemo(() => monthBounds(month), [month]);

  const buildOpts = useCallback(
    (offset: number): FetchTxOptions => ({
      profileId: profileId ?? undefined,
      startTs: bounds.start,
      endTs: bounds.end,
      type: typeFilter === "ALL" ? undefined : typeFilter,
      categoryId: categoryFilter ?? undefined,
      accountId: accountFilter ?? undefined,
      tagId: tagFilter ?? undefined,
      search: debouncedSearch || undefined,
      limit: PAGE_SIZE,
      offset,
    }),
    [
      profileId,
      bounds,
      typeFilter,
      categoryFilter,
      accountFilter,
      tagFilter,
      debouncedSearch,
    ]
  );

  const loadInitial = useCallback(async () => {
    if (!profileId) return;
    setLoading(true);
    const rows = await fetchTransactionsWithTags(buildOpts(0));
    setItems(rows);
    setHasMore(rows.length === PAGE_SIZE);
    setLoading(false);
  }, [profileId, buildOpts]);

  useEffect(() => {
    loadInitial();
  }, [loadInitial, refreshKey]);

  const loadMore = async () => {
    if (loadingMore || !hasMore || loading) return;
    setLoadingMore(true);
    const rows = await fetchTransactionsWithTags(buildOpts(items.length));
    setItems((prev) => [...prev, ...rows]);
    setHasMore(rows.length === PAGE_SIZE);
    setLoadingMore(false);
  };

  const sections = useMemo(() => {
    const map = new Map<string, TransactionWithTags[]>();
    for (const tx of items) {
      const k = dayKey(tx.timestamp);
      const arr = map.get(k) ?? [];
      arr.push(tx);
      map.set(k, arr);
    }
    return Array.from(map.entries()).map(([k, data]) => ({
      key: k,
      title: dayHeaderLabel(data[0].timestamp),
      // Day net mirrors the dashboard: my share of a split, and paybacks don't
      // count as income — so day totals still add up to the month total.
      net: data.reduce((s, t) => {
        if (t.excluded || t.reimbursement) return s;
        const mine = t.myShare ?? t.amount;
        return s + (t.type === "CREDIT" ? mine : -mine);
      }, 0),
      data,
    }));
  }, [items]);

  const openEdit = (id: string) =>
    router.push({ pathname: "/transaction/[id]", params: { id } });
  const openAdd = () =>
    router.push({ pathname: "/transaction/[id]", params: { id: "new" } });
  const openSplit = (id: string) =>
    router.push({ pathname: "/split/[txId]", params: { txId: id } });

  // Long-press → "Map this merchant". Pull UPI ID / normalized merchant from the
  // originating SMS when this was an auto row; fall back to the note otherwise.
  const openMap = async (tx: TransactionWithTags) => {
    haptics.tick();
    let upiId: string | null = null;
    let merchantNorm: string | null = null;
    let upiClass = null as MapTarget["upiClass"];
    if (tx.rawMessageId) {
      const raw = await getRawMessage(tx.rawMessageId);
      const parsed = raw ? parsedFromMessage(raw) : null;
      upiId = parsed?.upiId ?? null;
      merchantNorm = parsed?.merchantNorm ?? null;
      upiClass = parsed?.upiClass ?? null;
    }
    if (!merchantNorm) merchantNorm = normalizeMerchantName(tx.note);
    if (!merchantNorm && !upiId) {
      toast({ message: "No merchant to map on this transaction.", type: "info" });
      return;
    }
    const title = [tx.note?.trim() || merchantNorm, upiId].filter(Boolean).join(" · ");
    setMapTarget({
      title: title || "Merchant",
      upiId,
      upiClass,
      merchantNorm,
      categoryId: tx.categoryId,
      tagNames: tx.tags.map((t) => t.name),
    });
  };

  /**
   * Deleting a split transaction takes its split rows with it (FK cascade), and
   * Undo re-creates the row under a fresh id — so the shares can't come back.
   * Ask first when there's a balance riding on it.
   */
  const handleDelete = (tx: TransactionWithTags) => {
    if (tx.splitCount > 0) {
      Alert.alert(
        "Delete a split transaction?",
        `It's split with ${tx.splitCount} ${tx.splitCount === 1 ? "person" : "people"}. Deleting it clears those shares from your balances, and Undo won't bring them back.`,
        [
          { text: "Cancel", style: "cancel" },
          { text: "Delete", style: "destructive", onPress: () => doDelete(tx) },
        ]
      );
      return;
    }
    doDelete(tx);
  };

  const doDelete = async (tx: TransactionWithTags) => {
    setItems((prev) => prev.filter((t) => t.id !== tx.id));
    haptics.warning();
    try {
      await deleteTransaction(tx.id);
      bumpRefresh();
    } catch {
      toast({ message: "Couldn’t delete. Try again.", type: "error" });
      loadInitial();
      return;
    }
    toast({
      message: "Transaction deleted",
      actionLabel: "Undo",
      type: "info",
      onAction: async () => {
        await createTransaction({
          profileId: tx.profileId,
          categoryId: tx.categoryId,
          amount: tx.amount,
          type: tx.type,
          timestamp: tx.timestamp,
          note: tx.note,
          tagNames: tx.tags.map((t) => t.name),
          excluded: tx.excluded,
          accountId: tx.accountId,
          reimbursement: tx.reimbursement,
        });
        bumpRefresh();
      },
    });
  };

  const filtersActive =
    typeFilter !== "ALL" ||
    categoryFilter !== null ||
    accountFilter !== null ||
    tagFilter !== null ||
    debouncedSearch !== "";
  const filterCategory = categories.find((c) => c.id === categoryFilter) ?? null;
  const filterAccount = accounts.find((a) => a.id === accountFilter) ?? null;
  const filterTag = tags.find((t) => t.id === tagFilter) ?? null;

  const facetCount =
    (categoryFilter !== null ? 1 : 0) + (accountFilter !== null ? 1 : 0) + (tagFilter !== null ? 1 : 0);

  const toggleExcluded = async (tx: TransactionWithTags) => {
    await setTransactionExcluded(tx.id, !tx.excluded);
    haptics.confirm();
    toast({
      message: tx.excluded ? "Counted in totals again" : "Excluded from totals",
      actionLabel: "Undo",
      onAction: async () => {
        await setTransactionExcluded(tx.id, tx.excluded);
        bumpRefresh();
      },
    });
    bumpRefresh();
  };

  const clearFilters = () => {
    setTypeFilter("ALL");
    setCategoryFilter(null);
    setAccountFilter(null);
    setTagFilter(null);
    setSearch("");
  };

  return (
    <Screen>
      <LargeTitle
        title="Ledger"
        right={
          <MonthSwitcher
            date={month}
            onPrev={() => stepMonth(-1)}
            onNext={() => stepMonth(1)}
            onPressLabel={() => setMonthSheet(true)}
          />
        }
      />

      <View style={styles.filters}>
        <View style={styles.searchRow}>
          <View style={[styles.searchWrap, { backgroundColor: colors.surface }]}>
            <AppIcon name="MagnifyingGlass" size={18} color={colors.textTertiary} />
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder="Search merchants, notes, amounts"
              placeholderTextColor={colors.textTertiary}
              cursorColor={colors.accent}
              selectionColor={colors.accent}
              style={[styles.searchInput, { color: colors.text }]}
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="search"
            />
            {search ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Clear search"
                hitSlop={10}
                onPress={() => setSearch("")}
              >
                <AppIcon name="XCircle" size={18} weight="fill" color={colors.textTertiary} />
              </Pressable>
            ) : null}
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Filter transactions"
            onPress={() => setFilterSheet(true)}
            style={[styles.filterBtn, { backgroundColor: colors.surface }]}
          >
            <AppIcon name="SlidersHorizontal" size={20} color={colors.text} />
            {facetCount > 0 ? (
              <View style={[styles.filterDot, { backgroundColor: colors.accent, borderColor: colors.bg }]} />
            ) : null}
          </Pressable>
        </View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipsRow}
          keyboardShouldPersistTaps="handled"
        >
          {(
            [
              ["ALL", "All"],
              ["DEBIT", "Spent"],
              ["CREDIT", "Received"],
            ] as const
          ).map(([value, label]) => (
            <Chip
              key={value}
              label={label}
              selected={typeFilter === value}
              onPress={() => setTypeFilter(value)}
            />
          ))}
          {categoryFilter !== null ? (
            <Chip
              label={filterCategory?.name ?? "Category"}
              selected
              onPress={() => setFilterSheet(true)}
              onRemove={() => setCategoryFilter(null)}
            />
          ) : null}
          {accountFilter !== null ? (
            <Chip
              label={filterAccount ? accountDisplayName(filterAccount) : "Account"}
              selected
              onPress={() => setFilterSheet(true)}
              onRemove={() => setAccountFilter(null)}
            />
          ) : null}
          {tagFilter !== null ? (
            <Chip
              label={filterTag?.name ?? "Tag"}
              selected
              onPress={() => setFilterSheet(true)}
              onRemove={() => setTagFilter(null)}
            />
          ) : null}
        </ScrollView>
      </View>

      {loading ? null : sections.length === 0 ? (
        filtersActive ? (
          <EmptyState
            icon="MagnifyingGlass"
            title="Nothing matches"
            subtitle="Try a different search or clear the filters."
            ctaLabel="Clear filters"
            onCta={clearFilters}
          />
        ) : (
          <EmptyState
            icon="Receipt"
            title={`Nothing logged in ${format(month, "MMMM")}`}
            subtitle="Transactions show up here as they arrive, or add one yourself."
            ctaLabel="Add expense"
            onCta={openAdd}
          />
        )
      ) : (
        <Animated.View entering={FadeIn.duration(220)} style={styles.flex}>
        <SectionList
          sections={sections}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <TxRow
              tx={item}
              onPress={() => openEdit(item.id)}
              onLongPress={() => setActionTx(item)}
              onDelete={() => handleDelete(item)}
              onSplit={() => openSplit(item.id)}
            />
          )}
          renderSectionHeader={({ section }) => (
            <DayHeader label={section.title} net={section.net} />
          )}
          stickySectionHeadersEnabled
          onEndReached={loadMore}
          onEndReachedThreshold={0.4}
          onScroll={fab.onScroll}
          scrollEventThrottle={32}
          contentContainerStyle={styles.listContent}
          ListFooterComponent={
            loadingMore ? (
              <ActivityIndicator
                style={styles.footer}
                color={colors.textSecondary}
              />
            ) : null
          }
        />
        </Animated.View>
      )}

      <FAB onPress={openAdd} hidden={fab.hidden} />

      <LedgerFilterSheet
        visible={filterSheet}
        onClose={() => setFilterSheet(false)}
        categories={categories}
        accounts={accounts}
        tags={tags}
        categoryId={categoryFilter}
        accountId={accountFilter}
        tagId={tagFilter}
        onCategory={setCategoryFilter}
        onAccount={setAccountFilter}
        onTag={setTagFilter}
      />
      <ActionSheet
        visible={actionTx !== null}
        onClose={() => setActionTx(null)}
        title={actionTx ? displayMerchant(actionTx.note) || "Transaction" : undefined}
        subtitle={actionTx ? `${formatAmount(actionTx.amount)} · ${formatWhen(actionTx.timestamp)}` : undefined}
        actions={
          actionTx
            ? [
                { key: "edit", label: "Edit", icon: "PencilSimple", onPress: () => openEdit(actionTx.id) },
                ...(actionTx.type === "DEBIT"
                  ? [{ key: "split", label: "Split", icon: "Users", onPress: () => openSplit(actionTx.id) }]
                  : []),
                { key: "map", label: "Map merchant", icon: "Storefront", onPress: () => openMap(actionTx) },
                {
                  key: "exclude",
                  label: actionTx.excluded ? "Count in totals" : "Exclude from totals",
                  icon: actionTx.excluded ? "CheckCircle" : "Prohibit",
                  onPress: () => toggleExcluded(actionTx),
                },
                { key: "delete", label: "Delete", icon: "Trash", destructive: true, onPress: () => handleDelete(actionTx) },
              ]
            : []
        }
      />
      <MonthPickerSheet
        visible={monthSheet}
        onClose={() => setMonthSheet(false)}
        selected={month}
        onSelect={setMonth}
      />
      <MapMerchantSheet
        target={mapTarget}
        onClose={() => setMapTarget(null)}
        onSaved={bumpRefresh}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  filters: { paddingBottom: 8, gap: 12 },
  searchRow: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 16 },
  searchWrap: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 14,
    height: 46,
    borderRadius: 23,
  },
  searchInput: { flex: 1, fontSize: 15, paddingVertical: 0 },
  filterBtn: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: "center",
    justifyContent: "center",
  },
  filterDot: {
    position: "absolute",
    top: 7,
    right: 7,
    width: 9,
    height: 9,
    borderRadius: 5,
    borderWidth: 1.5,
  },
  chipsRow: { flexDirection: "row", gap: 8, paddingHorizontal: 16 },
  listContent: { paddingBottom: FAB_CLEARANCE },
  footer: { paddingVertical: 16 },
});

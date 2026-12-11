import { AppIcon } from "@/components/AppIcon";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { FadeIn } from "react-native-reanimated";
import { Text } from "@/components/Text";
import {
  LargeTitle,
  CategoryBar,
  EmptyState,
  FAB,
  FAB_CLEARANCE,
  useFabScroll,
  MonthPickerSheet,
  MonthSummary,
  MonthSwitcher,
  ProfilePickerSheet,
  Screen,
  TxRow,
} from "@/components";
import { CategoryStackBar, type StackSegment } from "@/components/CategoryStackBar";
import { PaceChart } from "@/components/PaceChart";
import { getDailySpend, getMonthlyTotals, getSpendByCategory } from "@/dao/stats";
import {
  findBatchSuggestion,
  snoozeSuggestion,
  type BatchSuggestion,
} from "@/dao/suggestions";
import { fetchTransactionsWithTags } from "@/dao/transactions";
import { PendingBanner } from "@/features/automation/PendingBanner";
import { BatchSuggestionCard } from "@/features/merchant-map/BatchSuggestionCard";
import {
  MapMerchantSheet,
  type MapTarget,
} from "@/features/merchant-map/MapMerchantSheet";
import { normalizeMerchantName } from "@/ingestion/rules/normalize";
import { format } from "date-fns";
import { monthBounds, monthKey, shiftMonth } from "@/lib/date";
import { haptics } from "@/lib/haptics";
import { cumulative, elapsedDays, paceDelta } from "@/lib/pace";
import { useLedgerStore } from "@/store/ledgerStore";
import { useMetaStore } from "@/store/metaStore";
import { useReviewStore } from "@/store/reviewStore";
import { typography, useTheme } from "@/theme";
import type { CategorySpend, MonthlyTotals, TransactionWithTags } from "@/types";

/** Category rows shown before "Show all"; the stack bar shows the top 5 + Other. */
const TOP_N = 3;
const STACK_N = 5;

export default function DashboardScreen() {
  const fab = useFabScroll();
  const { colors } = useTheme();
  const router = useRouter();

  const profileId = useLedgerStore((s) => s.profileId);
  const month = useLedgerStore((s) => s.month);
  const refreshKey = useLedgerStore((s) => s.refreshKey);
  const setProfileId = useLedgerStore((s) => s.setProfileId);
  const setMonth = useLedgerStore((s) => s.setMonth);
  const stepMonth = useLedgerStore((s) => s.stepMonth);
  const bumpRefresh = useLedgerStore((s) => s.bumpRefresh);
  const profiles = useMetaStore((s) => s.profiles);
  const refreshReview = useReviewStore((s) => s.refresh);

  const [totals, setTotals] = useState<MonthlyTotals>({
    income: 0,
    expense: 0,
    net: 0,
  });
  const [spend, setSpend] = useState<CategorySpend[]>([]);
  const [recent, setRecent] = useState<TransactionWithTags[]>([]);
  const [daily, setDaily] = useState<{ cur: number[]; prev: number[] }>({ cur: [], prev: [] });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [profileSheet, setProfileSheet] = useState(false);
  const [monthSheet, setMonthSheet] = useState(false);
  const [suggestion, setSuggestion] = useState<BatchSuggestion | null>(null);
  const [mapTarget, setMapTarget] = useState<MapTarget | null>(null);

  const load = useCallback(async () => {
    if (!profileId) return;
    const { start, end } = monthBounds(month);
    const prev = monthBounds(shiftMonth(month, -1));
    const [t, s, r, sug, cur, last] = await Promise.all([
      getMonthlyTotals(profileId, start, end),
      getSpendByCategory(profileId, start, end),
      fetchTransactionsWithTags({ profileId, startTs: start, endTs: end, limit: 3 }),
      findBatchSuggestion(),
      getDailySpend(profileId, start, end),
      getDailySpend(profileId, prev.start, prev.end),
    ]);
    setTotals(t);
    setDaily({ cur, prev: last });
    setSpend(s);
    setRecent(r);
    setSuggestion(sug);
    setLoading(false);
    refreshReview();
  }, [profileId, month, refreshReview]);

  const mapSuggestion = () => {
    if (!suggestion) return;
    setMapTarget({
      title: suggestion.merchant,
      upiId: null,
      upiClass: null,
      merchantNorm: normalizeMerchantName(suggestion.merchant),
      categoryId: null,
      tagNames: [],
    });
  };

  const dismissSuggestion = async () => {
    if (!suggestion) return;
    await snoozeSuggestion(suggestion.merchant);
    setSuggestion(null);
  };

  const onMapSaved = async () => {
    if (suggestion) {
      await snoozeSuggestion(suggestion.merchant);
      setSuggestion(null);
    }
    bumpRefresh();
  };

  useEffect(() => {
    load();
  }, [load, refreshKey]);

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const openAdd = () =>
    router.push({ pathname: "/transaction/[id]", params: { id: "new" } });
  const openEdit = (id: string) =>
    router.push({ pathname: "/transaction/[id]", params: { id } });

  const goToCategory = (row: CategorySpend) =>
    router.push({
      pathname: "/ledger",
      params: row.categoryId
        ? { categoryId: row.categoryId, type: "DEBIT" }
        : { type: "DEBIT" },
    });

  const currentProfile = profiles.find((p) => p.id === profileId) ?? null;
  const hasData = totals.income > 0 || totals.expense > 0;
  const totalSpend = spend.reduce((s, r) => s + r.total, 0);
  const visibleSpend = showAll ? spend : spend.slice(0, TOP_N);
  const pendingCount = useReviewStore((s) => s.pendingCount);

  const curCum = cumulative(daily.cur);
  const prevCum = cumulative(daily.prev);
  const elapsed = elapsedDays(monthBounds(month).start, daily.cur.length);
  const delta = paceDelta(curCum, prevCum, elapsed);
  const prevMonth = shiftMonth(month, -1);
  const drawKey = `${monthKey(month)}:${profileId}`;

  const stack: StackSegment[] = spend.slice(0, STACK_N).map((r) => ({
    key: r.categoryId ?? "uncategorized",
    color: r.color,
    value: r.total,
  }));
  const rest = spend.slice(STACK_N).reduce((sum, r) => sum + r.total, 0);
  if (rest > 0) stack.push({ key: "__other__", color: null, value: rest });

  // Swipe the hero sideways to change month.
  const swipeMonth = (dx: number) => {
    haptics.select();
    stepMonth(dx < 0 ? 1 : -1);
  };
  const heroSwipe = Gesture.Pan()
    .activeOffsetX([-24, 24])
    .failOffsetY([-14, 14])
    .runOnJS(true)
    .onEnd((e) => {
      if (Math.abs(e.translationX) > 60 || Math.abs(e.velocityX) > 600) swipeMonth(e.translationX);
    });

  return (
    <Screen>
      <LargeTitle
        left={
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Switch profile"
            onPress={() => profiles.length > 1 && setProfileSheet(true)}
            style={styles.profileBtn}
          >
            <Text style={[styles.profileName, { color: colors.text }]} numberOfLines={1}>
              {currentProfile?.name ?? "Dashboard"}
            </Text>
            {profiles.length > 1 ? (
              <AppIcon name="chevron-down" size={16} color={colors.textSecondary} />
            ) : null}
          </Pressable>
        }
        right={
          <MonthSwitcher
            date={month}
            onPrev={() => stepMonth(-1)}
            onNext={() => stepMonth(1)}
            onPressLabel={() => setMonthSheet(true)}
          />
        }
      />

      <ScrollView
        onScroll={fab.onScroll}
        scrollEventThrottle={32}
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.accent} />
        }
      >
        {/* Attention slot: pending review first, else a merchant suggestion. */}
        {pendingCount > 0 ? (
          <PendingBanner />
        ) : !loading && suggestion ? (
          <BatchSuggestionCard
            merchant={suggestion.merchant}
            count={suggestion.count}
            onMap={mapSuggestion}
            onDismiss={dismissSuggestion}
          />
        ) : null}
        {loading ? null : !hasData ? (
          <View style={styles.emptyWrap}>
            <EmptyState
              icon="Receipt"
              title={`Nothing spent yet in ${format(month, "MMMM")}`}
              subtitle="Expenses show up here as they arrive, or add one yourself."
              ctaLabel="Add expense"
              onCta={openAdd}
            />
          </View>
        ) : (
          <Animated.View entering={FadeIn.duration(220)} style={styles.sections}>
            <GestureDetector gesture={heroSwipe}>
              <View>
                <MonthSummary
                  expense={totals.expense}
                  income={totals.income}
                  net={totals.net}
                  monthName={format(month, "MMMM")}
                  delta={delta}
                  lastMonthName={format(prevMonth, "MMMM")}
                />
              </View>
            </GestureDetector>

            {daily.cur.length > 1 && elapsed > 0 ? (
              <PaceChart
                thisMonth={curCum}
                lastMonth={prevCum}
                elapsed={elapsed}
                thisLabel={format(month, "MMM")}
                lastLabel={format(prevMonth, "MMM")}
                drawKey={drawKey}
              />
            ) : null}

            {spend.length > 0 ? (
              <View style={styles.section}>
                <Text style={[styles.sectionLabel, { color: colors.text }]}>Spending</Text>
                <CategoryStackBar segments={stack} drawKey={drawKey} />
                <View style={styles.rows}>
                  {visibleSpend.map((row) => (
                    <CategoryBar
                      key={row.categoryId ?? "uncategorized"}
                      name={row.name}
                      color={row.color}
                      icon={row.icon}
                      amount={row.total}
                      share={totalSpend ? row.total / totalSpend : 0}
                      onPress={() => goToCategory(row)}
                    />
                  ))}
                </View>
                {spend.length > TOP_N ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => setShowAll((v) => !v)}
                    style={styles.showAll}
                  >
                    <Text style={[styles.showAllText, { color: colors.accent }]}>
                      {showAll ? "Show less" : `Show all ${spend.length}`}
                    </Text>
                    <AppIcon
                      name={showAll ? "CaretUp" : "CaretDown"}
                      size={14}
                      weight="bold"
                      color={colors.accent}
                    />
                  </Pressable>
                ) : null}
              </View>
            ) : (
              <Text style={[styles.noSpend, { color: colors.textSecondary }]}>
                No spending this month, only income.
              </Text>
            )}

            {recent.length > 0 ? (
              <View style={styles.section}>
                <View style={styles.recentHeader}>
                  <Text style={[styles.sectionLabel, styles.noMargin, { color: colors.text }]}>
                    Recent
                  </Text>
                  <Pressable accessibilityRole="button" hitSlop={8} onPress={() => router.push("/ledger")}>
                    <Text style={[styles.seeAll, { color: colors.accent }]}>See all</Text>
                  </Pressable>
                </View>
                <View style={styles.recentList}>
                  {recent.map((tx) => (
                    <TxRow key={tx.id} tx={tx} swipeable={false} onPress={() => openEdit(tx.id)} />
                  ))}
                </View>
              </View>
            ) : null}
          </Animated.View>
        )}
      </ScrollView>

      <FAB onPress={openAdd} hidden={fab.hidden} />

      <ProfilePickerSheet
        visible={profileSheet}
        onClose={() => setProfileSheet(false)}
        selectedId={profileId}
        onSelect={setProfileId}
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
        onSaved={onMapSaved}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: FAB_CLEARANCE, gap: 28 },
  profileBtn: { flexDirection: "row", alignItems: "center", gap: 4 },
  profileName: { fontSize: 20, fontWeight: "700", maxWidth: 160 },
  emptyWrap: { paddingTop: 80 },
  sections: { gap: 32 },
  rows: { marginTop: 8 },
  section: { gap: 8 },
  sectionLabel: { ...typography.headline },
  showAll: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingVertical: 10,
  },
  showAllText: { fontSize: 14, fontWeight: "600" },
  noSpend: { fontSize: 14, fontWeight: "500" },
  noMargin: { marginBottom: 0 },
  recentHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  seeAll: { fontSize: 14, fontWeight: "600" },
  recentList: { marginHorizontal: -20 },
});

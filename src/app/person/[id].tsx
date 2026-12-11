import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ActivityIndicator, Alert, ScrollView, StyleSheet, View } from "react-native";
import ReanimatedSwipeable, {
  type SwipeableMethods,
} from "react-native-gesture-handler/ReanimatedSwipeable";
import { AppIcon, type IconName } from "@/components/AppIcon";
import { Avatar } from "@/components/Avatar";
import { SuccessCheck } from "@/components/SuccessCheck";
import { Text } from "@/components/Text";
import {
  ActionSheet,
  Button,
  CategoryIcon,
  EmptyState,
  HeroStat,
  ListGroup,
  ListRow,
  PressScale,
  Screen,
  useToast,
} from "@/components";
import type { SheetAction } from "@/components/ActionSheet";
import { deletePersonAndRebalance, getPersonWithStats } from "@/dao/people";
import { getSplitsForPerson, settleLine, unsettleLine, unsettlePerson } from "@/dao/splits";
import { PersonEditorSheet } from "@/features/split/PersonEditorSheet";
import { SettleSheet } from "@/features/split/SettleSheet";
import { formatShortDate } from "@/lib/date";
import { haptics } from "@/lib/haptics";
import { displayMerchant } from "@/lib/merchantName";
import { formatAmount } from "@/lib/money";
import { lineOutstanding } from "@/lib/split";
import { useLedgerStore } from "@/store/ledgerStore";
import { tabularNums, typography, useTheme } from "@/theme";
import type { PersonWithStats, SplitWithTransaction } from "@/types";

/** Swipe right past the threshold to run `onAct`; the row springs back. */
function SwipeToAct({
  label,
  icon,
  tint,
  bg,
  onAct,
  children,
}: {
  label: string;
  icon: IconName;
  tint: string;
  bg: string;
  onAct: () => void;
  children: ReactNode;
}) {
  const ref = useRef<SwipeableMethods>(null);
  return (
    <ReanimatedSwipeable
      ref={ref}
      friction={1.6}
      leftThreshold={72}
      overshootLeft={false}
      onSwipeableWillOpen={() => haptics.threshold()}
      onSwipeableOpen={() => {
        ref.current?.close();
        onAct();
      }}
      renderLeftActions={() => (
        <View style={[styles.swipeAction, { backgroundColor: bg }]}>
          <AppIcon name={icon} size={20} color={tint} weight="bold" />
          <Text style={[typography.caption, { color: tint }]}>{label}</Text>
        </View>
      )}
    >
      {children}
    </ReanimatedSwipeable>
  );
}

export default function PersonScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const toast = useToast();
  const { colors } = useTheme();
  const bumpRefresh = useLedgerStore((s) => s.bumpRefresh);

  const [person, setPerson] = useState<PersonWithStats | null>(null);
  const [lines, setLines] = useState<SplitWithTransaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [settleOpen, setSettleOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [lineMenu, setLineMenu] = useState<SplitWithTransaction | null>(null);
  const [celebrate, setCelebrate] = useState(0);

  const load = useCallback(async () => {
    const [p, l] = await Promise.all([getPersonWithStats(id), getSplitsForPerson(id)]);
    setPerson(p);
    setLines(l);
    setLoading(false);
    return p;
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const refresh = async () => {
    const p = await load();
    bumpRefresh();
    return p;
  };

  /** After any settle: if the balance just hit zero, that's the celebration moment. */
  const afterSettle = async () => {
    const p = await refresh();
    if (p && p.outstanding <= 0.005) setCelebrate(Date.now());
  };

  const settleOne = async (line: SplitWithTransaction) => {
    await settleLine(line.id);
    haptics.confirm();
    await afterSettle();
    toast({
      message: `Marked ${formatAmount(lineOutstanding(line))} settled`,
      actionLabel: "Undo",
      type: "success",
      onAction: async () => {
        await unsettleLine(line.id);
        await refresh();
      },
    });
  };

  const reopenOne = async (line: SplitWithTransaction) => {
    await unsettleLine(line.id);
    haptics.select();
    await refresh();
    toast({ message: "Reopened", type: "info" });
  };

  const openTx = (line: SplitWithTransaction) =>
    router.push({ pathname: "/transaction/[id]", params: { id: line.transactionId } });

  if (loading) {
    return (
      <View style={[styles.loading, { backgroundColor: colors.bg }]}>
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  }

  if (!person) {
    return (
      <Screen edges={[]}>
        <EmptyState icon="User" title="Person not found" />
      </Screen>
    );
  }

  const open = lines.filter((l) => lineOutstanding(l) > 0.005);
  const done = lines.filter((l) => lineOutstanding(l) <= 0.005);
  const owes = person.outstanding > 0.005;

  const reopenAll = () =>
    Alert.alert(`Reopen every split with ${person.name}?`, "All their settled splits go back to unpaid.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Reopen all",
        style: "destructive",
        onPress: async () => {
          await unsettlePerson(person.id);
          haptics.reject();
          await refresh();
        },
      },
    ]);

  const confirmDelete = () =>
    Alert.alert(
      `Delete ${person.name}?`,
      person.lifetime > 0
        ? `Their shares (${formatAmount(person.lifetime)} in total) go back to counting as your own spending.`
        : "",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            await deletePersonAndRebalance(person.id);
            haptics.reject();
            bumpRefresh();
            router.back();
          },
        },
      ]
    );

  const menuActions: SheetAction[] = [
    { key: "edit", label: "Rename or add phone", icon: "PencilSimple", onPress: () => setEditOpen(true) },
    ...(done.length
      ? [{ key: "reopen", label: "Reopen all settled", icon: "ArrowCounterClockwise", onPress: reopenAll } satisfies SheetAction]
      : []),
    { key: "delete", label: "Delete person", icon: "Trash", destructive: true, onPress: confirmDelete },
  ];

  const lineActions = (line: SplitWithTransaction): SheetAction[] => [
    lineOutstanding(line) <= 0.005
      ? { key: "reopen", label: "Reopen", icon: "ArrowCounterClockwise", onPress: () => reopenOne(line) }
      : { key: "settle", label: "Mark settled", icon: "Check", onPress: () => settleOne(line) },
    { key: "open", label: "Open transaction", icon: "Receipt", onPress: () => openTx(line) },
  ];

  const renderLine = (line: SplitWithTransaction, settled: boolean) => {
    const outstanding = lineOutstanding(line);
    const meta = [
      formatShortDate(line.txTimestamp),
      `of ${formatAmount(line.txAmount, "never")}`,
      !settled && line.settledAmount > 0 ? `${formatAmount(line.settledAmount)} paid` : null,
    ]
      .filter(Boolean)
      .join(" · ");
    const tint = settled ? colors.textSecondary : colors.accent;
    return (
      <SwipeToAct
        key={line.id}
        label={settled ? "Reopen" : "Settle"}
        icon={settled ? "ArrowCounterClockwise" : "Check"}
        tint={tint}
        bg={settled ? colors.surfaceHigh : colors.accentSoft}
        onAct={() => (settled ? reopenOne(line) : settleOne(line))}
      >
        <ListRow
          leading={
            <View style={settled ? styles.dim : undefined}>
              <CategoryIcon color={line.txCategoryColor} icon={line.txCategoryIcon} size={40} />
            </View>
          }
          title={displayMerchant(line.txNote) || line.txCategoryName || "Transaction"}
          subtitle={meta}
          onPress={() => openTx(line)}
          onLongPress={() => {
            haptics.longPress();
            setLineMenu(line);
          }}
          style={{ backgroundColor: colors.surface }}
          trailing={
            settled ? (
              <View style={styles.trailing}>
                <Text style={[typography.body, tabularNums, { color: colors.textTertiary }]}>
                  {formatAmount(line.amount)}
                </Text>
                <AppIcon name="Check" size={16} color={colors.positive} weight="bold" />
              </View>
            ) : (
              <Text style={[typography.headline, tabularNums, { color: colors.text }]}>
                {formatAmount(outstanding)}
              </Text>
            )
          }
        />
      </SwipeToAct>
    );
  };

  return (
    <Screen edges={[]}>
      <Stack.Screen
        options={{
          title: person.name,
          headerRight: () => (
            <PressScale
              accessibilityRole="button"
              accessibilityLabel="More options"
              hitSlop={10}
              onPress={() => setMenuOpen(true)}
              haptic={null}
            >
              <AppIcon name="DotsThreeVertical" size={24} color={colors.text} weight="bold" />
            </PressScale>
          ),
        }}
      />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.heroRow}>
          <HeroStat
            label={owes ? "Owes you" : "All settled"}
            value={person.outstanding}
            animate
            paise="auto"
            sub={`${formatAmount(person.lifetime)} split all time${person.phone ? ` · ${person.phone}` : ""}`}
            style={styles.flex}
          />
          <Avatar name={person.name} size={56} muted={!owes} />
        </View>

        {owes ? (
          <Button label="Settle up" icon="Checks" onPress={() => setSettleOpen(true)} fullWidth />
        ) : null}

        {lines.length === 0 ? (
          <EmptyState
            icon="Receipt"
            title="No splits yet"
            subtitle={`Long-press a transaction in the Ledger and choose Split to share it with ${person.name}.`}
          />
        ) : null}

        {open.length ? (
          <ListGroup title={`Open · ${open.length}`} footer="Swipe right on a line to mark it settled.">
            {open.map((l) => renderLine(l, false))}
          </ListGroup>
        ) : null}

        {done.length ? (
          <ListGroup title={`Settled · ${done.length}`}>{done.map((l) => renderLine(l, true))}</ListGroup>
        ) : null}
      </ScrollView>

      <SuccessCheck playKey={celebrate} label={`${person.name} is all settled`} haptic={false} />

      <SettleSheet
        visible={settleOpen}
        onClose={() => setSettleOpen(false)}
        personId={person.id}
        personName={person.name}
        outstanding={person.outstanding}
        onSettled={afterSettle}
      />
      <PersonEditorSheet
        visible={editOpen}
        onClose={() => setEditOpen(false)}
        person={{ id: person.id, name: person.name, phone: person.phone }}
        onSaved={refresh}
      />
      <ActionSheet visible={menuOpen} onClose={() => setMenuOpen(false)} title={person.name} actions={menuActions} />
      <ActionSheet
        visible={!!lineMenu}
        onClose={() => setLineMenu(null)}
        title={lineMenu ? displayMerchant(lineMenu.txNote) || "Split" : undefined}
        subtitle={lineMenu ? formatAmount(lineMenu.amount) : undefined}
        actions={lineMenu ? lineActions(lineMenu) : []}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  loading: { flex: 1, alignItems: "center", justifyContent: "center" },
  content: { paddingHorizontal: 20, paddingTop: 12, gap: 20, paddingBottom: 40 },
  heroRow: { flexDirection: "row", alignItems: "center", gap: 16 },
  dim: { opacity: 0.5 },
  trailing: { flexDirection: "row", alignItems: "center", gap: 6 },
  swipeAction: { width: 96, alignItems: "center", justifyContent: "center", gap: 4 },
});

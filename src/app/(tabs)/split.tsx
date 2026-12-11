import { useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import { AppIcon } from "@/components/AppIcon";
import { Avatar } from "@/components/Avatar";
import { Text } from "@/components/Text";
import {
  Disclosure,
  EmptyState,
  HeroStat,
  LargeTitle,
  ListGroup,
  ListRow,
  PressScale,
  Screen,
} from "@/components";
import { listPeopleWithStats } from "@/dao/people";
import { PersonEditorSheet } from "@/features/split/PersonEditorSheet";
import { formatAmount } from "@/lib/money";
import { useLedgerStore } from "@/store/ledgerStore";
import { tabularNums, typography, useTheme } from "@/theme";
import type { PersonWithStats } from "@/types";

/**
 * Balances across everyone you've split with. Deliberately not month-scoped like
 * Home and Ledger: money owed doesn't reset in April, and hiding an old debt
 * behind a month switcher is how split tracking quietly fails.
 */
export default function SplitTab() {
  const { colors } = useTheme();
  const router = useRouter();
  const refreshKey = useLedgerStore((s) => s.refreshKey);

  const [people, setPeople] = useState<PersonWithStats[]>([]);
  const [loading, setLoading] = useState(true);
  const [addOpen, setAddOpen] = useState(false);
  const [showInfo, setShowInfo] = useState(false);

  const load = useCallback(async () => {
    setPeople(await listPeopleWithStats());
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load, refreshKey]);

  const owing = people.filter((p) => p.outstanding > 0.005);
  // Someone with history but nothing open is "settled up"; someone with no
  // history is just a name in the address book. Both sit under "Settled".
  const settled = people.filter((p) => p.outstanding <= 0.005);
  const total = owing.reduce((s, p) => s + p.outstanding, 0);

  const openPerson = (id: string) => router.push({ pathname: "/person/[id]", params: { id } });

  const header = (
    <LargeTitle
      title="Split"
      right={
        <PressScale
          accessibilityRole="button"
          accessibilityLabel="Add person"
          hitSlop={10}
          onPress={() => setAddOpen(true)}
          style={[styles.headerBtn, { backgroundColor: colors.surface }]}
        >
          <AppIcon name="UserPlus" size={20} color={colors.text} />
        </PressScale>
      }
    />
  );

  const editor = (
    <PersonEditorSheet
      visible={addOpen}
      onClose={() => setAddOpen(false)}
      person={null}
      onSaved={load}
    />
  );

  if (loading) return <Screen>{header}</Screen>;

  if (people.length === 0) {
    return (
      <Screen>
        {header}
        <EmptyState
          icon="Users"
          title="Split an expense to see who owes you"
          subtitle="Long-press any transaction in the Ledger and choose Split."
          ctaLabel="Open Ledger"
          onCta={() => router.push("/ledger")}
        />
        {editor}
      </Screen>
    );
  }

  return (
    <Screen>
      {header}
      <Animated.View entering={FadeIn.duration(220)} style={styles.flex}>
        <ScrollView contentContainerStyle={styles.content}>
          <View>
            <HeroStat
              label="Owed to you"
              value={total}
              animate
            paise="auto"
              sub={
                <PressScale
                  accessibilityRole="button"
                  accessibilityLabel="How split totals work"
                  onPress={() => setShowInfo((v) => !v)}
                  haptic={null}
                  style={styles.subRow}
                >
                  <Text style={[typography.footnote, { color: colors.textSecondary }]}>
                    {owing.length === 0
                      ? "Everyone’s settled up"
                      : `from ${owing.length} ${owing.length === 1 ? "person" : "people"}`}
                  </Text>
                  <AppIcon name="Info" size={15} color={colors.textTertiary} />
                </PressScale>
              }
            />
            {showInfo ? (
              <Animated.View entering={FadeIn.duration(180)}>
                <Text style={[typography.footnote, styles.info, { color: colors.textTertiary }]}>
                  Only your own share of a split counts toward your spending.
                </Text>
              </Animated.View>
            ) : null}
          </View>

          {owing.length ? (
            <ListGroup>
              {owing.map((p) => (
                <ListRow
                  key={p.id}
                  leading={<Avatar name={p.name} />}
                  title={p.name}
                  subtitle={`${p.openCount} open ${p.openCount === 1 ? "split" : "splits"}`}
                  onPress={() => openPerson(p.id)}
                  trailing={
                    <View style={styles.trailing}>
                      <Text style={[typography.headline, tabularNums, { color: colors.text }]}>
                        {formatAmount(p.outstanding)}
                      </Text>
                      <AppIcon name="chevron-forward" size={16} color={colors.textTertiary} />
                    </View>
                  }
                />
              ))}
            </ListGroup>
          ) : null}

          {settled.length ? (
            <Disclosure label={`Settled up · ${settled.length}`} defaultOpen={owing.length === 0}>
              <ListGroup>
                {settled.map((p) => (
                  <ListRow
                    key={p.id}
                    leading={<Avatar name={p.name} muted />}
                    title={p.name}
                    subtitle={
                      p.lifetime > 0 ? `${formatAmount(p.lifetime, "never")} split all time` : "No splits yet"
                    }
                    onPress={() => openPerson(p.id)}
                    chevron
                  />
                ))}
              </ListGroup>
            </Disclosure>
          ) : null}
        </ScrollView>
      </Animated.View>
      {editor}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { paddingHorizontal: 20, paddingTop: 8, gap: 20, paddingBottom: 40 },
  headerBtn: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  subRow: { flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start" },
  info: { marginTop: 8 },
  trailing: { flexDirection: "row", alignItems: "center", gap: 6 },
});

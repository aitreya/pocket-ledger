import { formatDistanceToNow } from "date-fns";
import Constants from "expo-constants";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { ScrollView, StyleSheet } from "react-native";
import { AppIcon } from "@/components/AppIcon";
import { LargeTitle, ListGroup, ListRow, Screen } from "@/components";
import { getLastBackupAt } from "@/backup/export";
import { countTransactions } from "@/dao/transactions";
import { getDatabaseSizeBytes } from "@/db/client";
import { useAutomationControls } from "@/features/automation/useAutomationControls";
import { formatBytes } from "@/lib/export";
import { useAutomationStore } from "@/store/automationStore";
import { useLedgerStore } from "@/store/ledgerStore";
import { useTheme } from "@/theme";

export default function SettingsScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const refreshKey = useLedgerStore((s) => s.refreshKey);
  const needApproval = useAutomationStore((s) => s.needApproval);
  const setNeedApproval = useAutomationStore((s) => s.setNeedApproval);
  const auto = useAutomationControls();

  const [lastBackupAt, setLastBackupAt] = useState<number | null>(null);
  const [txCount, setTxCount] = useState<number | null>(null);
  const [dbSize, setDbSize] = useState(0);

  // Re-read after any data change: a restore (or its undo) rewrites all of it.
  useEffect(() => {
    getLastBackupAt().then(setLastBackupAt).catch(() => {});
    countTransactions().then(setTxCount).catch(() => {});
    setDbSize(getDatabaseSizeBytes());
  }, [refreshKey]);

  const version = Constants.expoConfig?.version ?? "1.0.0";
  const organize = (tab: string) =>
    router.push({ pathname: "/settings/organize", params: { tab } });

  return (
    <Screen>
      <LargeTitle title="Settings" />
      <ScrollView contentContainerStyle={styles.content}>
        <ListGroup title="Automation">
          <ListRow
            icon="Lightning"
            title="Auto-add from SMS & email"
            switchValue={auto.enabled}
            onSwitchChange={auto.toggle}
          />
          {auto.enabled ? (
            <ListRow
              icon="CheckCircle"
              title="Ask before adding"
              switchValue={needApproval}
              onSwitchChange={setNeedApproval}
            />
          ) : null}
          <ListRow
            icon="GitBranch"
            title="Sources & rules"
            subtitle={auto.statusText}
            trailing={
              auto.needsFix ? <AppIcon name="WarningCircle" size={20} color={colors.caution} /> : undefined
            }
            onPress={() => router.push("/settings/automation")}
            chevron
          />
        </ListGroup>

        <ListGroup title="Organize">
          <ListRow icon="Tag" title="Categories" onPress={() => organize("categories")} chevron />
          <ListRow icon="BookmarkSimple" title="Tags" onPress={() => organize("tags")} chevron />
          <ListRow icon="CreditCard" title="Accounts" onPress={() => organize("accounts")} chevron />
          <ListRow icon="Users" title="Profiles" onPress={() => organize("profiles")} chevron />
        </ListGroup>

        <ListGroup title="Data">
          <ListRow
            icon="Database"
            title="Backup, import & export"
            subtitle={
              lastBackupAt
                ? `Last backup ${formatDistanceToNow(lastBackupAt, { addSuffix: true })}`
                : "Never backed up"
            }
            onPress={() => router.push("/settings/data")}
            chevron
          />
        </ListGroup>

        <ListGroup
          title="About"
          footer={
            txCount == null
              ? undefined
              : `${txCount.toLocaleString("en-IN")} transaction${txCount === 1 ? "" : "s"} · ${formatBytes(dbSize)}`
          }
        >
          <ListRow icon="Info" title="Version" value={version} />
        </ListGroup>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 120, gap: 28 },
});

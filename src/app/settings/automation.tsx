import { useRouter } from "expo-router";
import { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { Text } from "@/components/Text";
import { BottomSheet, Button, DateTimeField, ListGroup, ListRow, Screen, useToast } from "@/components";
import { OwnNameSheet } from "@/features/automation/OwnNameSheet";
import { useAutomationControls } from "@/features/automation/useAutomationControls";
import { reprocessRange } from "@/ingestion/reprocess";
import { useAutomationStore } from "@/store/automationStore";
import { useReviewStore } from "@/store/reviewStore";
import { useTheme } from "@/theme";

const WEEK = 7 * 24 * 60 * 60 * 1000;

/** Where transactions come from, how they're added, and the tools to fix misses. */
export default function AutomationScreen() {
  const { colors, typography } = useTheme();
  const router = useRouter();
  const toast = useToast();
  const auto = useAutomationControls();
  const needApproval = useAutomationStore((s) => s.needApproval);
  const setNeedApproval = useAutomationStore((s) => s.setNeedApproval);
  const ownName = useAutomationStore((s) => s.ownName);
  const refreshReview = useReviewStore((s) => s.refresh);

  const [nameSheet, setNameSheet] = useState(false);
  const [reprocessOpen, setReprocessOpen] = useState(false);
  const [reprocessing, setReprocessing] = useState(false);
  const [fromTs, setFromTs] = useState(() => Date.now() - WEEK);
  const [toTs, setToTs] = useState(() => Date.now());

  const openReprocess = () => {
    const now = Date.now();
    setFromTs(now - WEEK);
    setToTs(now);
    setReprocessOpen(true);
  };

  const doReprocess = async () => {
    if (reprocessing || fromTs >= toTs) return;
    setReprocessing(true);
    try {
      const { pending, captured } = await reprocessRange(fromTs, toTs);
      await refreshReview();
      toast({
        message: `Re-processed · ${pending} to review${captured ? ` · ${captured} new` : ""}`,
        type: "success",
      });
      setReprocessOpen(false);
    } catch {
      toast({ message: "Re-process failed. Try again.", type: "error" });
    } finally {
      setReprocessing(false);
    }
  };

  const smsValue = auto.smsOk ? "On" : auto.perm === "blocked" ? "Open settings" : "Allow";
  const emailSubtitle =
    auto.email.state === "off"
      ? "Not connected"
      : auto.email.state === "reconnect"
        ? `Sign in again · ${auto.email.user}`
        : auto.email.user ?? undefined;

  return (
    <Screen edges={[]}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {!auto.enabled ? (
          <ListGroup footer="New bank SMS and emails show up for review once this is on.">
            <ListRow
              icon="Lightning"
              title="Auto-add from SMS & email"
              switchValue={auto.enabled}
              onSwitchChange={auto.toggle}
            />
          </ListGroup>
        ) : null}

        <ListGroup title="Sources">
          <ListRow
            icon="ChatText"
            title="Bank SMS"
            value={auto.enabled ? smsValue : undefined}
            onPress={auto.enabled && !auto.smsOk ? auto.fixSms : undefined}
            chevron={auto.enabled && !auto.smsOk}
          />
          <ListRow
            icon="Envelope"
            title="Email alerts"
            subtitle={emailSubtitle}
            onPress={() => router.push("/automation/email")}
            chevron
          />
        </ListGroup>

        <ListGroup
          title="Behaviour"
          footer={
            needApproval
              ? "Every transaction waits for you in Review."
              : "Complete ones (name, amount, spent or received) are added straight away. The rest wait in Review."
          }
        >
          <ListRow
            icon="CheckCircle"
            title="Ask before adding"
            switchValue={needApproval}
            onSwitchChange={setNeedApproval}
          />
          <ListRow
            icon="User"
            title="Your name"
            subtitle={ownName ?? "Spots transfers between your own accounts"}
            onPress={() => setNameSheet(true)}
            chevron
          />
        </ListGroup>

        <ListGroup title="Learning">
          <ListRow
            icon="Storefront"
            title="Merchant map"
            subtitle="Rename merchants and set their categories"
            onPress={() => router.push("/automation/routes")}
            chevron
          />
        </ListGroup>

        <ListGroup title="Troubleshoot">
          <ListRow
            icon="ArrowsClockwise"
            title="Re-process messages"
            subtitle="Scan a date range again for missed ones"
            onPress={openReprocess}
            chevron
          />
          <ListRow
            icon="Prohibit"
            title="Ignored messages"
            onPress={() => router.push("/automation/ignored")}
            chevron
          />
          <ListRow
            icon="FunnelSimple"
            title="Senders"
            subtitle="Only needed for a bank Ledger doesn't know"
            onPress={() => router.push("/automation/sender-allowlist")}
            chevron
          />
          <ListRow
            icon="Wrench"
            title="Parsing rules"
            subtitle="Only needed for a message format Ledger can't read"
            onPress={() => router.push("/automation/parsing-rules")}
            chevron
          />
        </ListGroup>
      </ScrollView>

      <OwnNameSheet visible={nameSheet} onClose={() => setNameSheet(false)} />

      <BottomSheet visible={reprocessOpen} onClose={() => setReprocessOpen(false)} title="Re-process messages">
        <View style={styles.sheet}>
          <Text style={[typography.footnote, { color: colors.textSecondary }]}>
            Reads saved messages in this window again and re-scans your inbox for any it missed.
            Transactions you already added aren’t touched.
          </Text>
          <ListGroup raised>
            <DateTimeField row label="From" value={fromTs} onChange={setFromTs} />
            <DateTimeField row label="To" value={toTs} onChange={setToTs} />
          </ListGroup>
          <Button
            label={reprocessing ? "Re-processing…" : "Re-process"}
            onPress={doReprocess}
            loading={reprocessing}
            disabled={reprocessing || fromTs >= toTs}
          />
        </View>
      </BottomSheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 48, gap: 28 },
  sheet: { gap: 14, paddingBottom: 8 },
});

import { useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Alert, Linking, ScrollView, StyleSheet, View } from "react-native";
import { Text, TextInput } from "@/components/Text";
import {
  Button,
  Card,
  Screen,
  SegmentedControl,
  ListGroup,
  ListRow,
  useToast,
} from "@/components";
import {
  connectEmailAccount,
  disconnectEmailAccount,
  getEmailStatus,
  GMAIL,
  requestBackfill,
  type EmailProvider,
  type EmailStatus,
} from "@/ingestion/email/account";
import { ImapError } from "@/ingestion/email/imap/client";
import { isImapAvailable } from "@/ingestion/email/imap/transport";
import { runForegroundIngestion } from "@/ingestion/foreground";
import { requestImmediateEmailSync } from "@/ingestion/sources/emailImap";
import { useAutomationStore } from "@/store/automationStore";
import { useTheme } from "@/theme";

const APP_PASSWORDS_URL = "https://myaccount.google.com/apppasswords";

type Backfill = "0" | "7" | "30";

function ago(ms: number | null): string {
  if (ms == null) return "Never";
  const min = Math.round((Date.now() - ms) / 60_000);
  if (min < 1) return "Just now";
  if (min < 60) return `${min} min ago`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h} h ago`;
  return new Date(ms).toLocaleDateString();
}

function friendlyError(e: unknown, provider: EmailProvider): string {
  if (e instanceof ImapError) {
    if (e.kind === "AUTH") {
      return provider === "gmail"
        ? `Gmail rejected the sign-in (${e.message}). Use a 16-letter app password, not your Google password.`
        : `The mail server rejected the sign-in (${e.message}).`;
    }
    if (e.kind === "CONNECT") return "Couldn't reach the mail server. Check the connection and server name.";
    if (e.kind === "TIMEOUT") return "The mail server didn't answer in time. Try again.";
    if (e.kind === "TLS") return `Secure connection failed: ${e.message}`;
    return e.message;
  }
  return e instanceof Error ? e.message : "Couldn't connect.";
}

export default function EmailSourceScreen() {
  const { colors, radius } = useTheme();
  const router = useRouter();
  const toast = useToast();
  const automationOn = useAutomationStore((s) => s.enabled);
  const available = isImapAvailable();

  const [status, setStatus] = useState<EmailStatus | null>(null);
  const [provider, setProvider] = useState<EmailProvider>("gmail");
  const [host, setHost] = useState("");
  const [port, setPort] = useState("993");
  const [user, setUser] = useState("");
  const [password, setPassword] = useState("");
  const [backfill, setBackfill] = useState<Backfill>("0");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const s = await getEmailStatus();
    setStatus(s);
    if (s.account) {
      setProvider(s.account.provider);
      setUser(s.account.user);
      if (s.account.provider === "other") {
        setHost(s.account.host);
        setPort(String(s.account.port));
      }
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const syncNow = async () => {
    setBusy(true);
    try {
      requestImmediateEmailSync();
      await runForegroundIngestion();
    } finally {
      await load();
      setBusy(false);
    }
  };

  const connect = async () => {
    setError(null);
    const portNum = Number(port);
    if (provider === "other" && (!host.trim() || !Number.isInteger(portNum))) {
      setError("Enter the IMAP server and port.");
      return;
    }
    setBusy(true);
    try {
      await connectEmailAccount({
        provider,
        host: provider === "gmail" ? GMAIL.host : host,
        port: provider === "gmail" ? GMAIL.port : portNum,
        user,
        password,
        backfillDays: Number(backfill),
      });
      setPassword("");
      toast({ message: "Email connected", type: "success" });
      if (automationOn) {
        requestImmediateEmailSync();
        await runForegroundIngestion();
      }
    } catch (e) {
      setError(friendlyError(e, provider));
    } finally {
      await load();
      setBusy(false);
    }
  };

  const fetchOlder = () => {
    const pick = (days: number) => async () => {
      await requestBackfill(days);
      await syncNow();
      toast({ message: `Checked email from the last ${days} days` });
    };
    Alert.alert("Fetch older emails", "Read bank alerts from further back. Ones already captured are skipped.", [
      { text: "Cancel", style: "cancel" },
      { text: "7 days", onPress: pick(7) },
      { text: "30 days", onPress: pick(30) },
      { text: "90 days", onPress: pick(90) },
    ]);
  };

  const disconnect = () => {
    Alert.alert(
      "Disconnect email?",
      "The app password is deleted from this phone. Transactions already captured stay.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Disconnect",
          style: "destructive",
          onPress: async () => {
            await disconnectEmailAccount();
            setUser("");
            await load();
          },
        },
      ]
    );
  };

  if (!status) return <Screen edges={[]}>{null}</Screen>;

  const connected = status.account != null && !status.authFailed && status.hasPassword;
  const inputStyle = [
    styles.input,
    { color: colors.text, backgroundColor: colors.surfaceHigh, borderRadius: radius.input },
  ];

  return (
    <Screen edges={[]}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {!available ? (
          <Notice text="Email sync needs the Android app build." />
        ) : !automationOn ? (
          <Notice text="Turn on auto-ingestion in Settings for email to sync." />
        ) : null}

        {connected ? (
          <>
            <ListGroup title="Account">
              <ListRow icon="Envelope" title="Address" value={status.account!.user} />
              <ListRow icon="time-outline" title="Last sync" value={ago(status.lastSyncAt)} />
              {status.lastError ? (
                <ListRow
                  icon="alert-circle-outline"
                  title="Last error"
                  subtitle={`${status.lastError.message} · ${ago(status.lastError.at)}`}
                />
              ) : null}
            </ListGroup>

            <View style={styles.actions}>
              <Button
                label="Sync now"
                icon="refresh"
                onPress={syncNow}
                loading={busy}
                disabled={!available || !automationOn}
              />
              <Button
                label="Fetch older emails"
                icon="time-outline"
                variant="secondary"
                onPress={fetchOlder}
                disabled={busy || !available || !automationOn}
              />
            </View>

            <ListGroup>
              <ListRow
                icon="filter-outline"
                title="Email senders"
                subtitle="Which addresses are read"
                onPress={() => router.push("/automation/sender-allowlist")}
                chevron
              />
              <ListRow icon="log-out-outline" title="Disconnect" onPress={disconnect} destructive />
            </ListGroup>
          </>
        ) : (
          <Card>
            <View style={styles.form}>
              {status.account ? (
                <Text style={[styles.warning, { color: colors.text }]}>
                  {status.lastError?.message ?? "Sign in again to resume email sync."}
                </Text>
              ) : null}

              <SegmentedControl
                segments={[
                  { label: "Gmail", value: "gmail" },
                  { label: "Other (IMAP)", value: "other" },
                ]}
                value={provider}
                onChange={setProvider}
              />

              {provider === "other" ? (
                <View style={styles.row}>
                  <TextInput
                    value={host}
                    onChangeText={setHost}
                    placeholder="imap.example.com"
                    placeholderTextColor={colors.textSecondary}
                    autoCapitalize="none"
                    autoCorrect={false}
                    style={[...inputStyle, styles.flex]}
                  />
                  <TextInput
                    value={port}
                    onChangeText={setPort}
                    placeholder="993"
                    placeholderTextColor={colors.textSecondary}
                    keyboardType="number-pad"
                    style={[...inputStyle, styles.port]}
                  />
                </View>
              ) : null}

              <TextInput
                value={user}
                onChangeText={setUser}
                placeholder="you@gmail.com"
                placeholderTextColor={colors.textSecondary}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="email-address"
                autoComplete="email"
                style={inputStyle}
              />
              <TextInput
                value={password}
                onChangeText={setPassword}
                placeholder={provider === "gmail" ? "16-letter app password" : "Password"}
                placeholderTextColor={colors.textSecondary}
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="off"
                secureTextEntry
                style={inputStyle}
              />

              {provider === "gmail" ? (
                <Text style={[styles.hint, { color: colors.textSecondary }]}>
                  Needs 2-Step Verification on your Google account. Create an app password named
                  “Ledger”, paste it here, and revoke it there any time.{" "}
                  <Text
                    style={{ color: colors.accent, fontWeight: "600" }}
                    onPress={() => Linking.openURL(APP_PASSWORDS_URL)}
                  >
                    Create app password ›
                  </Text>
                </Text>
              ) : null}

              <Text style={[styles.label, { color: colors.textSecondary }]}>Start reading from</Text>
              <SegmentedControl
                segments={[
                  { label: "Now", value: "0" },
                  { label: "7 days ago", value: "7" },
                  { label: "30 days ago", value: "30" },
                ]}
                value={backfill}
                onChange={setBackfill}
              />

              {error ? <Text style={[styles.warning, { color: colors.text }]}>{error}</Text> : null}

              <Button
                label={status.account ? "Reconnect" : "Connect"}
                icon="mail-outline"
                onPress={connect}
                loading={busy}
                disabled={!available || !user.trim() || !password.trim()}
              />

              <Text style={[styles.hint, { color: colors.textSecondary }]}>
                Ledger signs in from this phone only, over an encrypted connection. It reads mail
                from your bank senders without marking it read or changing anything, and keeps the
                password in Android’s encrypted keystore. Nothing is sent anywhere else.
              </Text>

              {status.account ? (
                <Button label="Disconnect" variant="ghost" onPress={disconnect} />
              ) : null}
            </View>
          </Card>
        )}
      </ScrollView>
    </Screen>
  );
}

function Notice({ text }: { text: string }) {
  const { colors } = useTheme();
  return (
    <Card>
      <Text style={[styles.hint, { color: colors.caution }]}>{text}</Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 16 },
  form: { gap: 12 },
  row: { flexDirection: "row", gap: 8 },
  flex: { flex: 1 },
  port: { width: 80 },
  input: { paddingHorizontal: 12, paddingVertical: 10, fontSize: 15 },
  label: { fontSize: 13, fontWeight: "600", marginTop: 4 },
  hint: { fontSize: 13, lineHeight: 18 },
  warning: { fontSize: 14, lineHeight: 20 },
  actions: { gap: 10 },
});

import { useFonts } from "expo-font";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { ActivityIndicator, AppState, StyleSheet, View } from "react-native";
import { Text } from "@/components/Text";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { ToastProvider } from "@/components";
import { getDefaultProfile } from "@/dao/profiles";
import { getDb } from "@/db/client";
import { runForegroundIngestion } from "@/ingestion/foreground";
import { registerIngestionSources } from "@/ingestion/sources";
import { useAutomationStore } from "@/store/automationStore";
import { useLedgerStore } from "@/store/ledgerStore";
import { useMetaStore } from "@/store/metaStore";
import { useTheme } from "@/theme";
import { FONT_ASSETS, FONT_FAMILY } from "@/theme/fonts";

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  const [dataReady, setDataReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fontsLoaded, fontError] = useFonts(FONT_ASSETS);
  const loadAll = useMetaStore((s) => s.loadAll);
  const setProfileId = useLedgerStore((s) => s.setProfileId);
  const loadAutomation = useAutomationStore((s) => s.load);

  useEffect(() => {
    (async () => {
      try {
        await getDb(); // open + pragmas + migrate + seed
        await loadAll();
        const def = await getDefaultProfile();
        if (def) setProfileId(def.id);
        await loadAutomation();
        registerIngestionSources();
      } catch (e) {
        setError(e instanceof Error ? e.message : "Failed to initialize the app.");
      } finally {
        setDataReady(true);
      }
    })();
  }, [loadAll, setProfileId, loadAutomation]);

  // Hold the splash until both the DB layer and the font files are ready, so the
  // first paint uses Geist (no fallback-font flash). A font load
  // failure shouldn't brick boot — fall through to the system font.
  const ready = dataReady && (fontsLoaded || !!fontError);
  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => {});
  }, [ready]);

  // Drain SMS on every foreground (and once after boot) on Android.
  useEffect(() => {
    if (!ready) return;
    runForegroundIngestion().catch(() => {});
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") runForegroundIngestion().catch(() => {});
    });
    return () => sub.remove();
  }, [ready]);

  return (
    <GestureHandlerRootView style={styles.flex}>
      <SafeAreaProvider>
        <ToastProvider>
          {ready ? <RootNavigator error={error} /> : <BootGate />}
        </ToastProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

function RootNavigator({ error }: { error: string | null }) {
  const { colors, dark } = useTheme();
  if (error) return <BootError message={error} />;
  return (
    <>
      <StatusBar style={dark ? "light" : "dark"} />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.bg },
          headerTitleStyle: { fontFamily: FONT_FAMILY.semibold, fontSize: 20 },
          headerTintColor: colors.text,
          headerShadowVisible: false,
          contentStyle: { backgroundColor: colors.bg },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen
          name="transaction/[id]"
          options={{
            presentation: "modal",
            headerShown: false,
            animation: "slide_from_bottom",
          }}
        />
        <Stack.Screen
          name="split/[txId]"
          options={{
            presentation: "modal",
            headerShown: false,
            animation: "slide_from_bottom",
          }}
        />
        <Stack.Screen
          name="review"
          options={{
            presentation: "modal",
            headerShown: false,
            animation: "slide_from_bottom",
          }}
        />
        <Stack.Screen name="person/[id]" options={{ title: "Split history" }} />
        <Stack.Screen name="settings/automation" options={{ title: "Sources & rules" }} />
        <Stack.Screen name="settings/organize" options={{ title: "Organize" }} />
        <Stack.Screen name="settings/data" options={{ title: "Data" }} />
        <Stack.Screen
          name="automation/sender-allowlist"
          options={{ title: "Senders" }}
        />
        <Stack.Screen name="automation/routes" options={{ title: "Merchant map" }} />
        <Stack.Screen
          name="automation/parsing-rules"
          options={{ title: "Parsing rules" }}
        />
        <Stack.Screen
          name="automation/ignored"
          options={{ title: "Ignored messages" }}
        />
        <Stack.Screen name="automation/email" options={{ title: "Email" }} />
      </Stack>
    </>
  );
}

function BootGate() {
  const { colors } = useTheme();
  return (
    <View style={[styles.center, { backgroundColor: colors.bg }]}>
      <ActivityIndicator color={colors.accent} />
    </View>
  );
}

function BootError({ message }: { message: string }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.center, { backgroundColor: colors.bg }]}>
      <Text style={[styles.errorTitle, { color: colors.text }]}>
        Couldn’t start the app
      </Text>
      <Text style={[styles.errorBody, { color: colors.textSecondary }]}>
        {message}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24, gap: 8 },
  errorTitle: { fontSize: 18, fontWeight: "700" },
  errorBody: { fontSize: 14, textAlign: "center" },
});

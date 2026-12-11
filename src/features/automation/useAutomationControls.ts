import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Alert, Linking } from "react-native";
import { useToast } from "@/components";
import { getEmailStatus } from "@/ingestion/email/account";
import { runForegroundIngestion } from "@/ingestion/foreground";
import { startSmsFromNow } from "@/ingestion/sources/smsOnOpen";
import {
  checkSmsPermission,
  requestSmsPermission,
  type SmsPermissionStatus,
} from "@/lib/smsPermission";
import { useAutomationStore } from "@/store/automationStore";
import { useReviewStore } from "@/store/reviewStore";

export type EmailState = "off" | "ok" | "reconnect";

/**
 * Auto-add switch, SMS permission and email status, shared by the Settings
 * hub and the Automation screen. Re-reads permission and email on focus, so
 * coming back from system settings or the email screen shows the new state.
 */
export function useAutomationControls() {
  const toast = useToast();
  const enabled = useAutomationStore((s) => s.enabled);
  const setEnabled = useAutomationStore((s) => s.setEnabled);
  const [perm, setPerm] = useState<SmsPermissionStatus>("denied");
  const [email, setEmail] = useState<{ state: EmailState; user: string | null }>({
    state: "off",
    user: null,
  });

  useFocusEffect(
    useCallback(() => {
      checkSmsPermission().then(setPerm);
      getEmailStatus().then((s) => {
        if (!s.account) setEmail({ state: "off", user: null });
        else if (s.authFailed || !s.hasPassword) setEmail({ state: "reconnect", user: s.account.user });
        else setEmail({ state: "ok", user: s.account.user });
      });
    }, [])
  );

  const enable = async () => {
    await setEnabled(true);
    setPerm("granted");
    // Forward-only: pin the read bookmark to now so enabling doesn't surface a
    // pile of historical SMS. Older messages can be pulled via Re-process.
    await startSmsFromNow();
    toast({ message: "On. New bank messages will show up for review." });
    await runForegroundIngestion();
  };

  const requestAndEnable = async () => {
    const status = await requestSmsPermission();
    setPerm(status);
    if (status === "granted") {
      await enable();
    } else if (status === "blocked") {
      Alert.alert(
        "Permission needed",
        "Allow SMS access for Ledger in system settings to read bank messages.",
        [
          { text: "Cancel", style: "cancel" },
          { text: "Open settings", onPress: () => Linking.openSettings() },
        ]
      );
    }
  };

  const toggle = async (next: boolean) => {
    if (!next) {
      await setEnabled(false);
      useReviewStore.getState().close();
      return;
    }
    const status = await checkSmsPermission();
    setPerm(status);
    if (status === "granted") {
      await enable();
      return;
    }
    Alert.alert(
      "Read bank SMS",
      "Ledger reads financial SMS on your device to suggest transactions.\n\n• Nothing is sent anywhere\n• You review every transaction\n• Turn off any time",
      [
        { text: "Not now", style: "cancel" },
        { text: "Continue", onPress: requestAndEnable },
      ]
    );
  };

  /** Grant SMS access, or open system settings once Android stops asking. */
  const fixSms = () => (perm === "blocked" ? Linking.openSettings() : requestAndEnable());

  const smsOk = perm === "granted";
  const needsFix = enabled && (!smsOk || email.state === "reconnect");
  const statusText = !enabled
    ? "Off"
    : [
        smsOk ? "SMS on" : "SMS needs access",
        email.state === "ok" ? "Email on" : email.state === "reconnect" ? "Email needs sign-in" : "Email off",
      ].join(" · ");

  return { enabled, toggle, perm, smsOk, fixSms, email, needsFix, statusText };
}

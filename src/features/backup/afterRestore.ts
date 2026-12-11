import { Alert, Platform } from "react-native";
import { reloadAppState } from "@/backup/reloadAppState";
import { runForegroundIngestion } from "@/ingestion/foreground";
import { checkSmsPermission, requestSmsPermission } from "@/lib/smsPermission";
import { useAutomationStore } from "@/store/automationStore";

const turnOffAutomation = () => useAutomationStore.getState().setEnabled(false);

/**
 * Brings the app in line with a database that was just replaced: reloads every
 * store, then — since an OS permission can't travel in a backup — makes sure
 * SMS capture restored as "on" can actually read SMS on this phone. Restored
 * read bookmarks + the raw_messages hash dedup keep the catch-up drain from
 * re-adding anything already in the ledger.
 */
export async function afterRestore(): Promise<void> {
  await reloadAppState();
  if (Platform.OS !== "android" || !useAutomationStore.getState().enabled) return;

  if ((await checkSmsPermission()) === "granted") {
    runForegroundIngestion().catch(() => {});
    return;
  }
  Alert.alert(
    "Allow SMS access",
    "SMS capture was on in this backup. Allow Ledger to read bank SMS on this phone to keep it running.",
    [
      { text: "Turn it off", style: "cancel", onPress: () => void turnOffAutomation() },
      {
        text: "Allow",
        onPress: async () => {
          if ((await requestSmsPermission()) === "granted") {
            runForegroundIngestion().catch(() => {});
          } else {
            await turnOffAutomation();
          }
        },
      },
    ]
  );
}

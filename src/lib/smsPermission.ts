import { PermissionsAndroid, Platform } from "react-native";

export type SmsPermissionStatus = "granted" | "denied" | "blocked" | "unavailable";

/** Current READ_SMS status without prompting. */
export async function checkSmsPermission(): Promise<SmsPermissionStatus> {
  if (Platform.OS !== "android") return "unavailable";
  const granted = await PermissionsAndroid.check(
    PermissionsAndroid.PERMISSIONS.READ_SMS
  );
  return granted ? "granted" : "denied";
}

/**
 * Requests READ_SMS via the OS dialog. Returns "blocked" if the user chose
 * "never ask again" (caller should then deep-link to app settings).
 */
export async function requestSmsPermission(): Promise<SmsPermissionStatus> {
  if (Platform.OS !== "android") return "unavailable";
  const result = await PermissionsAndroid.request(
    PermissionsAndroid.PERMISSIONS.READ_SMS,
    {
      title: "Read bank SMS",
      message:
        "Ledger reads financial SMS on your device to suggest transactions. Nothing is sent anywhere and you review every transaction.",
      buttonPositive: "Allow",
      buttonNegative: "Not now",
    }
  );
  if (result === PermissionsAndroid.RESULTS.GRANTED) return "granted";
  if (result === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN) return "blocked";
  return "denied";
}

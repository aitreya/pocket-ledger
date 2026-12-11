import { requireOptionalNativeModule } from "expo-modules-core";
import { Platform } from "react-native";

export interface NativeSmsMessage {
  /** Sender address / DLT header, e.g. "VM-HDFCBK". */
  address: string | null;
  body: string | null;
  /** Epoch ms (from the SMS, not when we read it). */
  date: number;
}

// `null` on iOS / any platform where the native module isn't linked.
const ExpoSmsReader = requireOptionalNativeModule<{
  getMessagesSince(since: number): Promise<NativeSmsMessage[]>;
}>("ExpoSmsReader");

/** True only where the native SMS reader is available (Android dev/standalone build). */
export function isSmsReaderAvailable(): boolean {
  return Platform.OS === "android" && ExpoSmsReader != null;
}

/**
 * Returns inbox SMS with `date` strictly greater than `since` (epoch ms), oldest
 * first. Requires READ_SMS to already be granted; returns [] where unavailable.
 */
export async function getMessagesSince(
  since: number
): Promise<NativeSmsMessage[]> {
  if (!ExpoSmsReader) return [];
  return ExpoSmsReader.getMessagesSince(since);
}

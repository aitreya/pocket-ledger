import { requireOptionalNativeModule } from "expo-modules-core";
import { Platform } from "react-native";

/**
 * Raw result of one tagged IMAP command. Each untagged response is a list of
 * segments: even indexes are text, odd indexes are the literal that followed
 * the preceding `{n}`. Strings are ISO-8859-1 (one char per byte).
 */
export interface NativeImapResult {
  status: string;
  text: string;
  responses: string[][];
}

interface ExpoImapNative {
  connect(host: string, port: number, timeoutMs: number): Promise<string>;
  command(command: string): Promise<NativeImapResult>;
  close(): Promise<void>;
}

// `null` on iOS / any platform where the native module isn't linked.
const ExpoImap = requireOptionalNativeModule<ExpoImapNative>("ExpoImap");

/** True only where the native IMAP transport is available (Android dev/standalone build). */
export function isImapAvailable(): boolean {
  return Platform.OS === "android" && ExpoImap != null;
}

function native(): ExpoImapNative {
  if (!ExpoImap) throw new Error("Email sync needs the Android app build.");
  return ExpoImap;
}

/** Opens a verified TLS connection and returns the server greeting. */
export function connect(host: string, port: number, timeoutMs: number): Promise<string> {
  return native().connect(host, port, timeoutMs);
}

/** Sends one command (the module adds the tag) and reads up to its completion. */
export function command(cmd: string): Promise<NativeImapResult> {
  return native().command(cmd);
}

export function close(): Promise<void> {
  return ExpoImap ? ExpoImap.close() : Promise.resolve();
}

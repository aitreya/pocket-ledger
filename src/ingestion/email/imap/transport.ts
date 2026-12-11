import * as NativeImap from "@modules/expo-imap";
import type { NativeImapResult } from "@modules/expo-imap";

export type ImapResult = NativeImapResult;

/** The wire layer the client talks through: native in the app, scripted in tests. */
export interface ImapTransport {
  connect(host: string, port: number, timeoutMs: number): Promise<string>;
  command(cmd: string): Promise<ImapResult>;
  close(): Promise<void>;
}

export const nativeTransport: ImapTransport = {
  connect: (host, port, timeoutMs) => NativeImap.connect(host, port, timeoutMs),
  command: (cmd) => NativeImap.command(cmd),
  close: () => NativeImap.close(),
};

export { isImapAvailable } from "@modules/expo-imap";

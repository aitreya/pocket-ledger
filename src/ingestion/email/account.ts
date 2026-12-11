import * as SecureStore from "expo-secure-store";
import { kvDelete, kvGet, kvSet } from "@/dao/kv";
import { ensureEmailRuleSeeds } from "@/db/seedEmailRules";
import { ensureEmailSenderSeeds } from "@/db/seedEmailSenders";
import { nativeTransport, type ImapTransport } from "./imap/transport";
import { probeAccount, SYNC_LIMITS, type ImapAccount, type ImapBookmark } from "./sync";

/**
 * Email account state. The password lives only in SecureStore (Android
 * Keystore, excluded from Auto Backup by the expo-secure-store plugin). Every
 * other value is non-secret and lives in app_kv, so an app backup restored on
 * another phone brings the account but not the password: the screen then asks
 * to reconnect.
 */
export const EMAIL_KEYS = {
  account: "email:imap:account",
  bookmark: "email:imap:bookmark",
  lastSyncAt: "email:imap:lastSyncAt",
  lastAttemptAt: "email:imap:lastAttemptAt",
  lastError: "email:imap:lastError",
  authFailed: "email:imap:authFailed",
  backfillSince: "email:imap:backfillSince",
} as const;

const PASSWORD_KEY = "email.imap.password";

export type EmailProvider = "gmail" | "other";

export interface EmailAccount extends ImapAccount {
  provider: EmailProvider;
  connectedAt: number;
}

export const GMAIL = { host: "imap.gmail.com", port: 993 } as const;

export interface EmailStatus {
  account: EmailAccount | null;
  /** False after an app restore on a new phone, or if the keystore was reset. */
  hasPassword: boolean;
  /** Sync is paused until the user reconnects (password rejected or missing). */
  authFailed: boolean;
  lastSyncAt: number | null;
  lastError: { message: string; at: number } | null;
  backfillPending: boolean;
}

function parseJson<T>(raw: string | null): T | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

const toNumber = (raw: string | null): number | null => {
  if (raw == null) return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
};

export async function getEmailAccount(): Promise<EmailAccount | null> {
  const a = parseJson<EmailAccount>(await kvGet(EMAIL_KEYS.account));
  return a && typeof a.host === "string" && typeof a.user === "string" ? a : null;
}

export async function getImapPassword(): Promise<string | null> {
  try {
    return await SecureStore.getItemAsync(PASSWORD_KEY);
  } catch {
    // Unreadable (e.g. keystore reset): treat as missing.
    return null;
  }
}

export async function getBookmark(): Promise<ImapBookmark | null> {
  const b = parseJson<ImapBookmark>(await kvGet(EMAIL_KEYS.bookmark));
  return b && Number.isFinite(b.uidValidity) && Number.isFinite(b.lastUid) ? b : null;
}

export async function saveBookmark(b: ImapBookmark): Promise<void> {
  await kvSet(EMAIL_KEYS.bookmark, JSON.stringify(b));
}

export async function getNumberKey(
  key: (typeof EMAIL_KEYS)[keyof typeof EMAIL_KEYS]
): Promise<number | null> {
  return toNumber(await kvGet(key));
}

export async function setNumberKey(
  key: (typeof EMAIL_KEYS)[keyof typeof EMAIL_KEYS],
  value: number
): Promise<void> {
  await kvSet(key, String(value));
}

export async function clearKey(key: (typeof EMAIL_KEYS)[keyof typeof EMAIL_KEYS]): Promise<void> {
  await kvDelete(key);
}

export async function isAuthPaused(): Promise<boolean> {
  return (await kvGet(EMAIL_KEYS.authFailed)) === "1";
}

export async function setAuthPaused(message: string, now: number): Promise<void> {
  await kvSet(EMAIL_KEYS.authFailed, "1");
  await recordError(message, now);
}

export async function recordError(message: string, now: number): Promise<void> {
  await kvSet(EMAIL_KEYS.lastError, JSON.stringify({ message, at: now }));
}

/** True when an account is saved and sync isn't paused (password present or not). */
export async function isEmailConfigured(): Promise<boolean> {
  return (await getEmailAccount()) != null && !(await isAuthPaused());
}

export async function getEmailStatus(): Promise<EmailStatus> {
  const [account, password, authFailed, lastSyncAt, lastError, backfill] = await Promise.all([
    getEmailAccount(),
    getImapPassword(),
    isAuthPaused(),
    getNumberKey(EMAIL_KEYS.lastSyncAt),
    kvGet(EMAIL_KEYS.lastError),
    kvGet(EMAIL_KEYS.backfillSince),
  ]);
  return {
    account,
    hasPassword: password != null,
    authFailed,
    lastSyncAt,
    lastError: parseJson(lastError),
    backfillPending: backfill != null,
  };
}

/** Google shows app passwords as "abcd efgh ijkl mnop"; the spaces aren't part of it. */
export function normalizePassword(provider: EmailProvider, password: string): string {
  return provider === "gmail" ? password.replace(/\s+/g, "") : password;
}

/**
 * Signs in once to check the details, then saves them. The bookmark is pinned
 * to the newest message, so only mail after this moment is read, plus the last
 * `backfillDays` days if asked.
 */
export async function connectEmailAccount(
  input: {
    provider: EmailProvider;
    host: string;
    port: number;
    user: string;
    password: string;
    backfillDays: number;
  },
  deps: { transport?: ImapTransport; now?: number } = {}
): Promise<void> {
  const now = deps.now ?? Date.now();
  const account: EmailAccount = {
    provider: input.provider,
    host: input.host.trim().toLowerCase(),
    port: input.port,
    user: input.user.trim(),
    connectedAt: now,
  };
  const password = normalizePassword(input.provider, input.password);
  const { bookmark } = await probeAccount(deps.transport ?? nativeTransport, account, password);

  await SecureStore.setItemAsync(PASSWORD_KEY, password);
  await kvSet(EMAIL_KEYS.account, JSON.stringify(account));
  await saveBookmark(bookmark);
  await kvDelete(EMAIL_KEYS.authFailed);
  await kvDelete(EMAIL_KEYS.lastError);
  await kvDelete(EMAIL_KEYS.lastAttemptAt);
  if (input.backfillDays > 0) {
    await setNumberKey(EMAIL_KEYS.backfillSince, now - input.backfillDays * SYNC_LIMITS.dayMs);
  } else {
    await kvDelete(EMAIL_KEYS.backfillSince);
  }
  await ensureEmailSenderSeeds();
  await ensureEmailRuleSeeds();
}

/** Removes the password and every email setting. Stored messages stay. */
export async function disconnectEmailAccount(): Promise<void> {
  try {
    await SecureStore.deleteItemAsync(PASSWORD_KEY);
  } catch {
    // Nothing stored.
  }
  for (const key of Object.values(EMAIL_KEYS)) await kvDelete(key);
}

/** Queues a one-off search for mail since `days` ago on the next sync. */
export async function requestBackfill(days: number, now = Date.now()): Promise<void> {
  await setNumberKey(EMAIL_KEYS.backfillSince, now - days * SYNC_LIMITS.dayMs);
}

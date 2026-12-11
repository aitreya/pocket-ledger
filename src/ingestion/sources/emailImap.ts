import { listAllowlist } from "@/dao/senderAllowlist";
import { ensureEmailRuleSeeds } from "@/db/seedEmailRules";
import { ensureEmailSenderSeeds } from "@/db/seedEmailSenders";
import { newId } from "@/lib/id";
import {
  clearKey,
  EMAIL_KEYS,
  getBookmark,
  getEmailAccount,
  getImapPassword,
  getNumberKey,
  isAuthPaused,
  recordError,
  saveBookmark,
  setAuthPaused,
  setNumberKey,
} from "../email/account";
import { ImapError } from "../email/imap/client";
import { isImapAvailable, nativeTransport, type ImapTransport } from "../email/imap/transport";
import { syncMailbox, type ImapBookmark } from "../email/sync";
import type { IncomingMessage, MessageSource } from "../types";

/** Foreground syncs closer together than this are skipped ("Sync now" bypasses it). */
export const EMAIL_MIN_INTERVAL_MS = 60_000;

interface Staged {
  bookmark: ImapBookmark;
  syncedAt: number;
  clearBackfill: boolean;
}

// Captured in fetch(), saved only in commit() after the batch is stored. The
// engine's run lock means there is never a second fetch in between.
let staged: Staged | null = null;
let forceNext = false;

const deps: { transport: ImapTransport; available: () => boolean; now: () => number } = {
  transport: nativeTransport,
  available: isImapAvailable,
  now: () => Date.now(),
};

/** Test seam. */
export function __setEmailSourceDeps(next: Partial<typeof deps>): void {
  Object.assign(deps, next);
}

/** Makes the next run skip the 60 s throttle (the "Sync now" button). */
export function requestImmediateEmailSync(): void {
  forceNext = true;
}

export const emailImapSource: MessageSource = {
  id: "email-imap",
  platform: "android",
  async fetch(): Promise<IncomingMessage[]> {
    staged = null;
    if (!deps.available()) return [];
    const account = await getEmailAccount();
    if (!account || (await isAuthPaused())) return [];

    const now = deps.now();
    const lastAttempt = await getNumberKey(EMAIL_KEYS.lastAttemptAt);
    if (!forceNext && lastAttempt != null && now - lastAttempt < EMAIL_MIN_INTERVAL_MS) return [];
    forceNext = false;
    await setNumberKey(EMAIL_KEYS.lastAttemptAt, now);

    const password = await getImapPassword();
    if (!password) {
      // Typically an app backup restored on a new phone: SecureStore isn't backed up.
      await setAuthPaused("Reconnect email: the app password isn't saved on this phone.", now);
      return [];
    }

    await ensureEmailSenderSeeds();
    await ensureEmailRuleSeeds();
    const senderPatterns = (await listAllowlist())
      .filter((e) => e.enabled && e.channel === "EMAIL")
      .map((e) => e.pattern);
    if (senderPatterns.length === 0) {
      await recordError("No email senders are enabled in the sender allowlist.", now);
      return [];
    }

    const backfillSince = await getNumberKey(EMAIL_KEYS.backfillSince);
    try {
      const result = await syncMailbox({
        transport: deps.transport,
        account,
        password,
        bookmark: await getBookmark(),
        senderPatterns,
        backfillSince,
        lastSyncAt: await getNumberKey(EMAIL_KEYS.lastSyncAt),
        now,
        newId,
      });
      staged = { bookmark: result.bookmark, syncedAt: now, clearBackfill: backfillSince != null };
      return result.messages;
    } catch (e) {
      const err = e instanceof ImapError ? e : null;
      const message = err?.message ?? "Email sync failed.";
      if (err?.kind === "AUTH") await setAuthPaused(message, now);
      else await recordError(message, now);
      throw e; // the engine logs it and skips commit
    }
  },
  async commit(): Promise<void> {
    if (!staged) return;
    const s = staged;
    staged = null;
    await saveBookmark(s.bookmark);
    await setNumberKey(EMAIL_KEYS.lastSyncAt, s.syncedAt);
    await clearKey(EMAIL_KEYS.lastError);
    if (s.clearBackfill) await clearKey(EMAIL_KEYS.backfillSince);
  },
};

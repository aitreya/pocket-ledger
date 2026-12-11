import type { IncomingMessage } from "../types";
import { senderAddress } from "./address";
import { emailBodyText } from "./htmlToText";
import { ImapClient } from "./imap/client";
import { fromTerms, searchCriteria } from "./imap/search";
import type { ImapTransport } from "./imap/transport";
import { parseEmail, parseInternalDate } from "./mime";

export interface ImapAccount {
  host: string;
  port: number;
  user: string;
}

/** Where the last successful sync stopped, per mailbox incarnation. */
export interface ImapBookmark {
  uidValidity: number;
  lastUid: number;
}

export const SYNC_LIMITS = {
  /** First bytes of each message to download (statements' PDFs never come down whole). */
  maxBytesPerMessage: 256 * 1024,
  /** Messages per UID FETCH. */
  fetchChunk: 25,
  /** New messages per sync; the bookmark advances so the next sync continues. */
  maxNewMessages: 200,
  /** Messages a one-off "fetch older" search may bring in (newest kept). */
  maxBackfillMessages: 300,
  /** Body text kept per message. */
  maxBodyChars: 8000,
  timeoutMs: 30_000,
  dayMs: 24 * 60 * 60 * 1000,
} as const;

export interface SyncInput {
  transport: ImapTransport;
  account: ImapAccount;
  password: string;
  /** null right after connecting: pins the bookmark to "now" without fetching. */
  bookmark: ImapBookmark | null;
  /** Enabled EMAIL allowlist patterns; they become the server-side FROM filter. */
  senderPatterns: string[];
  /** One-off date search on top of the incremental one ("fetch older emails"). */
  backfillSince?: number | null;
  /** Used when UIDVALIDITY changed and UIDs can't be trusted. */
  lastSyncAt?: number | null;
  now: number;
  newId: () => string;
}

export interface SyncResult {
  messages: IncomingMessage[];
  bookmark: ImapBookmark;
  mailbox: string;
  /** More new mail is waiting than this sync fetched. */
  more: boolean;
}

/** Signs in, checks the mailbox, and signs out. Used by the connect screen. */
export async function probeAccount(
  transport: ImapTransport,
  account: ImapAccount,
  password: string
): Promise<{ mailbox: string; bookmark: ImapBookmark }> {
  const client = new ImapClient(transport);
  try {
    await client.open(account.host, account.port, SYNC_LIMITS.timeoutMs);
    await client.login(account.user, password);
    const mailbox = await client.findAllMailbox();
    const info = await client.examine(mailbox);
    return { mailbox, bookmark: { uidValidity: info.uidValidity, lastUid: info.uidNext - 1 } };
  } finally {
    await client.logout();
  }
}

/**
 * One read-only IMAP session: sign in, open the All Mail (or INBOX) folder
 * with EXAMINE, search bank senders only, download new alerts, convert them
 * into pipeline messages, and sign out. The returned bookmark is for the
 * caller to save only after the messages are stored.
 */
export async function syncMailbox(input: SyncInput): Promise<SyncResult> {
  const terms = fromTerms(input.senderPatterns);
  const client = new ImapClient(input.transport);
  try {
    await client.open(input.account.host, input.account.port, SYNC_LIMITS.timeoutMs);
    await client.login(input.account.user, input.password);
    const mailbox = await client.findAllMailbox();
    const info = await client.examine(mailbox);
    const head = info.uidNext - 1;

    const sameMailbox = input.bookmark != null && input.bookmark.uidValidity === info.uidValidity;
    const wanted = new Set<number>();
    let more = false;
    // With no senders to search, nothing was looked at: keep the old position.
    let lastUid = terms.length === 0 && sameMailbox ? input.bookmark!.lastUid : head;

    if (terms.length > 0 && input.bookmark != null) {
      if (sameMailbox) {
        const after = input.bookmark!.lastUid;
        // `UID n:*` always includes the newest message even when its UID < n.
        const fresh = (await client.searchUids(searchCriteria({ terms, minUid: after + 1 }))).filter(
          (u) => u > after
        );
        const take = fresh.slice(0, SYNC_LIMITS.maxNewMessages);
        take.forEach((u) => wanted.add(u));
        if (fresh.length > take.length) {
          more = true;
          lastUid = take[take.length - 1];
        } else {
          lastUid = Math.max(head, after, ...take);
        }
      } else {
        // The folder was recreated: UIDs changed meaning. Re-scan by date; the
        // pipeline's content hash drops anything already stored.
        const since = (input.lastSyncAt ?? input.now) - SYNC_LIMITS.dayMs;
        const uids = await client.searchUids(searchCriteria({ terms, since }));
        uids.slice(-SYNC_LIMITS.maxNewMessages).forEach((u) => wanted.add(u));
      }
    }

    if (terms.length > 0 && input.backfillSince != null) {
      const uids = await client.searchUids(
        searchCriteria({ terms, since: input.backfillSince - SYNC_LIMITS.dayMs })
      );
      uids
        .filter((u) => u <= lastUid)
        .slice(-SYNC_LIMITS.maxBackfillMessages)
        .forEach((u) => wanted.add(u));
    }

    const uids = [...wanted].sort((a, b) => a - b);
    const messages: IncomingMessage[] = [];
    for (let i = 0; i < uids.length; i += SYNC_LIMITS.fetchChunk) {
      const chunk = uids.slice(i, i + SYNC_LIMITS.fetchChunk);
      for (const item of await client.fetchRaw(chunk, SYNC_LIMITS.maxBytesPerMessage)) {
        const msg = toIncoming(item.raw, item.internalDate, input);
        if (msg) messages.push(msg);
      }
    }

    return { messages, bookmark: { uidValidity: info.uidValidity, lastUid }, mailbox, more };
  } finally {
    await client.logout();
  }
}

function toIncoming(
  raw: string,
  internalDate: string | null,
  input: Pick<SyncInput, "now" | "newId">
): IncomingMessage | null {
  const mail = parseEmail(raw);
  const sender = senderAddress(mail.from);
  if (!sender.includes("@")) return null;
  const body = emailBodyText({ html: mail.html, text: mail.text }).slice(0, SYNC_LIMITS.maxBodyChars);
  return {
    id: input.newId(),
    source: "email-imap",
    sender,
    subject: mail.subject || null,
    body,
    receivedAt: mail.date ?? (internalDate ? parseInternalDate(internalDate) : null) ?? input.now,
  };
}

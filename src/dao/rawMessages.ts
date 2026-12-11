import { getDb } from "@/db/client";
import { channelOfSource } from "@/ingestion/channel";
import { normalizeMerchantName } from "@/ingestion/rules/normalize";
import type {
  Channel,
  IngestionSourceId,
  ParsedMessage,
  RawMessage,
  RawMessageStatus,
} from "@/types";

interface RawRow {
  id: string;
  source: IngestionSourceId;
  channel: Channel | null;
  sender: string;
  subject: string | null;
  body: string;
  received_at: number;
  hash: string;
  status: RawMessageStatus;
  parsed_json: string | null;
  confidence: number | null;
  matched_rule: string | null;
  transaction_id: string | null;
  duplicate_of: string | null;
  created_at: number;
}

export const mapRawRow = (r: RawRow): RawMessage => ({
  id: r.id,
  source: r.source,
  channel: r.channel ?? channelOfSource(r.source),
  sender: r.sender,
  subject: r.subject ?? null,
  body: r.body,
  receivedAt: r.received_at,
  hash: r.hash,
  status: r.status,
  parsedJson: r.parsed_json,
  confidence: r.confidence,
  matchedRule: r.matched_rule,
  transactionId: r.transaction_id,
  duplicateOf: r.duplicate_of ?? null,
  createdAt: r.created_at,
});
const map = mapRawRow;

export interface InsertRawInput {
  id: string;
  source: IngestionSourceId;
  /** Defaults to the source's channel. */
  channel?: Channel;
  sender: string;
  subject?: string | null;
  body: string;
  receivedAt: number;
  hash: string;
  status: RawMessageStatus;
  parsed?: ParsedMessage | null;
  confidence?: number | null;
  matchedRule?: string | null;
  /** For a DUPLICATE of a committed transaction. */
  transactionId?: string | null;
  /** For a DUPLICATE of a pending message. */
  duplicateOf?: string | null;
}

export async function insertRawMessage(input: InsertRawInput): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `INSERT OR IGNORE INTO raw_messages
       (id, source, channel, sender, subject, body, received_at, hash, status,
        parsed_json, confidence, matched_rule, transaction_id, duplicate_of, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      input.id,
      input.source,
      input.channel ?? channelOfSource(input.source),
      input.sender,
      input.subject ?? null,
      input.body,
      input.receivedAt,
      input.hash,
      input.status,
      input.parsed ? JSON.stringify(input.parsed) : null,
      input.confidence ?? null,
      input.matchedRule ?? null,
      input.transactionId ?? null,
      input.duplicateOf ?? null,
      Date.now(),
    ]
  );
}

/**
 * Turns an already-stored message into a DUPLICATE (used when re-processing).
 * Exactly one of `transactionId` / `duplicateOf` is set.
 */
export async function markDuplicate(
  id: string,
  link: { transactionId?: string | null; duplicateOf?: string | null },
  parsed: ParsedMessage | null,
  confidence: number | null,
  matchedRule: string | null
): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `UPDATE raw_messages
        SET status = 'DUPLICATE', transaction_id = ?, duplicate_of = ?,
            parsed_json = ?, confidence = ?, matched_rule = ?
      WHERE id = ?`,
    [
      link.transactionId ?? null,
      link.duplicateOf ?? null,
      parsed ? JSON.stringify(parsed) : null,
      confidence,
      matchedRule,
      id,
    ]
  );
}

export async function existsByHash(hash: string): Promise<boolean> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ n: number }>(
    "SELECT COUNT(*) AS n FROM raw_messages WHERE hash = ?",
    [hash]
  );
  return (row?.n ?? 0) > 0;
}

export async function getPendingMessages(): Promise<RawMessage[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<RawRow>(
    "SELECT * FROM raw_messages WHERE status = 'PENDING' ORDER BY received_at ASC"
  );
  return rows.map(map);
}

export async function countPending(): Promise<number> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ n: number }>(
    "SELECT COUNT(*) AS n FROM raw_messages WHERE status = 'PENDING'"
  );
  return row?.n ?? 0;
}

/** Pending count + summed parsed amount (for the dashboard banner). */
export async function getPendingSummary(): Promise<{
  count: number;
  total: number;
}> {
  const pending = await getPendingMessages();
  let total = 0;
  for (const m of pending) {
    const p = parsedFromMessage(m);
    if (p?.amount) total += p.amount;
  }
  return { count: pending.length, total };
}

export async function getByStatus(
  status: RawMessageStatus,
  limit = 200
): Promise<RawMessage[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<RawRow>(
    "SELECT * FROM raw_messages WHERE status = ? ORDER BY received_at DESC LIMIT ?",
    [status, limit]
  );
  return rows.map(map);
}

export async function getRawMessage(id: string): Promise<RawMessage | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<RawRow>(
    "SELECT * FROM raw_messages WHERE id = ?",
    [id]
  );
  return row ? map(row) : null;
}

export async function setStatus(
  id: string,
  status: RawMessageStatus,
  parsed?: ParsedMessage | null,
  confidence?: number | null,
  matchedRule?: string | null
): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `UPDATE raw_messages
        SET status = ?, parsed_json = ?, confidence = ?, matched_rule = ?
      WHERE id = ?`,
    [
      status,
      parsed ? JSON.stringify(parsed) : null,
      confidence ?? null,
      matchedRule ?? null,
      id,
    ]
  );
}

/**
 * Links a committed transaction and flips the message to COMMITTED. Messages
 * already folded into this one as duplicates get the transaction link too, so
 * later dedup sees every sender that reported the payment.
 */
export async function markCommitted(
  id: string,
  transactionId: string
): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    "UPDATE raw_messages SET status = 'COMMITTED', transaction_id = ? WHERE id = ?",
    [transactionId, id]
  );
  await db.runAsync(
    "UPDATE raw_messages SET transaction_id = ? WHERE duplicate_of = ? AND status = 'DUPLICATE'",
    [transactionId, id]
  );
}

export async function markIgnored(id: string): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    "UPDATE raw_messages SET status = 'IGNORED' WHERE id = ?",
    [id]
  );
}

/** Re-process: reset un-committed rows back to NEW (never touches COMMITTED). */
export async function resetForReprocess(): Promise<number> {
  const db = await getDb();
  const result = await db.runAsync(
    "UPDATE raw_messages SET status = 'NEW' WHERE status IN ('PENDING','IGNORED','FAILED')"
  );
  return result.changes;
}

/** Ranged re-process: reset un-committed rows whose received_at ∈ [fromTs, toTs]. */
export async function resetForReprocessInRange(
  fromTs: number,
  toTs: number
): Promise<number> {
  const db = await getDb();
  const result = await db.runAsync(
    `UPDATE raw_messages SET status = 'NEW'
      WHERE status IN ('PENDING','IGNORED','FAILED')
        AND received_at >= ? AND received_at <= ?`,
    [fromTs, toTs]
  );
  return result.changes;
}

/** NEW messages with received_at ∈ [fromTs, toTs] (oldest first). */
export async function getNewInRange(
  fromTs: number,
  toTs: number
): Promise<RawMessage[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<RawRow>(
    `SELECT * FROM raw_messages
      WHERE status = 'NEW' AND received_at >= ? AND received_at <= ?
      ORDER BY received_at ASC`,
    [fromTs, toTs]
  );
  return rows.map(map);
}

/**
 * The stored parse of a message. The routing key is re-derived from the
 * merchant on every read, so messages staged before a normalizer change
 * (e.g. people keyed by full name) group and match like new ones.
 */
export function parsedFromMessage(m: RawMessage): ParsedMessage | null {
  if (!m.parsedJson) return null;
  try {
    const parsed = JSON.parse(m.parsedJson) as ParsedMessage;
    if (parsed.merchant) parsed.merchantNorm = normalizeMerchantName(parsed.merchant);
    return parsed;
  } catch {
    return null;
  }
}

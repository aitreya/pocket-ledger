import type { SQLiteDatabase } from "expo-sqlite";
import { getDb } from "@/db/client";
import { newId } from "@/lib/id";
import { normalizeRef } from "@/ingestion/matchExisting";
import { findOrCreateTagOn } from "./tags";
import type {
  AccountType,
  Tag,
  TransactionInput,
  TransactionWithTags,
  TxSource,
  TxType,
} from "@/types";

interface TxJoinRow {
  id: string;
  profile_id: string;
  category_id: string | null;
  amount: number;
  type: TxType;
  timestamp: number;
  note: string | null;
  created_at: number;
  updated_at: number;
  excluded: number;
  source: TxSource;
  raw_message_id: string | null;
  confidence: number | null;
  account_last4: string | null;
  account_id: string | null;
  my_share: number | null;
  reimbursement: number;
  split_count: number;
  category_name: string | null;
  category_color: string | null;
  category_icon: string | null;
  acc_bank: string | null;
  acc_last4: string | null;
  acc_type: AccountType | null;
  acc_label: string | null;
}

const SELECT_TX = `
  SELECT t.id, t.profile_id, t.category_id, t.amount, t.type, t.timestamp,
         t.note, t.created_at, t.updated_at, t.excluded,
         t.source, t.raw_message_id, t.confidence, t.account_last4, t.account_id,
         t.my_share, t.reimbursement,
         (SELECT COUNT(*) FROM transaction_splits s WHERE s.transaction_id = t.id) AS split_count,
         c.name AS category_name, c.color AS category_color, c.icon AS category_icon,
         a.bank AS acc_bank, a.last4 AS acc_last4, a.type AS acc_type, a.label AS acc_label
    FROM transactions t
    LEFT JOIN categories c ON c.id = t.category_id
    LEFT JOIN accounts a ON a.id = t.account_id`;

const mapTx = (r: TxJoinRow, tags: Tag[]): TransactionWithTags => ({
  id: r.id,
  profileId: r.profile_id,
  categoryId: r.category_id,
  amount: r.amount,
  type: r.type,
  timestamp: r.timestamp,
  note: r.note,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
  excluded: r.excluded === 1,
  source: r.source,
  rawMessageId: r.raw_message_id,
  confidence: r.confidence,
  accountLast4: r.account_last4,
  accountId: r.account_id,
  myShare: r.my_share,
  reimbursement: r.reimbursement === 1,
  splitCount: r.split_count,
  categoryName: r.category_name,
  categoryColor: r.category_color,
  categoryIcon: r.category_icon,
  account: r.account_id
    ? {
        id: r.account_id,
        bank: r.acc_bank ?? "",
        last4: r.acc_last4 ?? "",
        type: r.acc_type,
        label: r.acc_label,
      }
    : null,
  tags,
});

export interface FetchTxOptions {
  profileId?: string;
  /** Inclusive lower bound (epoch ms). */
  startTs?: number;
  /** Exclusive upper bound (epoch ms). */
  endTs?: number;
  categoryId?: string;
  type?: TxType;
  /** Substring match over `note`. */
  search?: string;
  accountId?: string;
  tagId?: string;
  limit?: number;
  offset?: number;
}

export async function fetchTransactionsWithTags(
  opts: FetchTxOptions = {}
): Promise<TransactionWithTags[]> {
  const db = await getDb();
  const where: string[] = [];
  const params: (string | number)[] = [];

  if (opts.profileId) {
    where.push("t.profile_id = ?");
    params.push(opts.profileId);
  }
  if (opts.startTs != null) {
    where.push("t.timestamp >= ?");
    params.push(opts.startTs);
  }
  if (opts.endTs != null) {
    where.push("t.timestamp < ?");
    params.push(opts.endTs);
  }
  if (opts.categoryId) {
    where.push("t.category_id = ?");
    params.push(opts.categoryId);
  }
  if (opts.type) {
    where.push("t.type = ?");
    params.push(opts.type);
  }
  if (opts.accountId) {
    where.push("t.account_id = ?");
    params.push(opts.accountId);
  }
  if (opts.search && opts.search.trim()) {
    where.push("t.note LIKE ? ESCAPE '\\'");
    params.push(`%${escapeLike(opts.search.trim())}%`);
  }
  if (opts.tagId) {
    where.push(
      "EXISTS (SELECT 1 FROM transaction_tags tt WHERE tt.transaction_id = t.id AND tt.tag_id = ?)"
    );
    params.push(opts.tagId);
  }

  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const limit = opts.limit ?? 50;
  const offset = opts.offset ?? 0;

  const rows = await db.getAllAsync<TxJoinRow>(
    `${SELECT_TX} ${whereSql} ORDER BY t.timestamp DESC LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );
  const tagsById = await fetchTagsFor(db, rows.map((r) => r.id));
  return rows.map((r) => mapTx(r, tagsById.get(r.id) ?? []));
}

export async function getTransaction(
  id: string
): Promise<TransactionWithTags | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<TxJoinRow>(
    `${SELECT_TX} WHERE t.id = ?`,
    [id]
  );
  if (!row) return null;
  const tagsById = await fetchTagsFor(db, [id]);
  return mapTx(row, tagsById.get(id) ?? []);
}

/** Provenance for AUTO (SMS-sourced) commits; omit for normal manual entry. */
export interface TxMeta {
  source?: TxSource;
  rawMessageId?: string | null;
  confidence?: number | null;
  accountLast4?: string | null;
  /** Payment reference (UPI RRN, UTR, …); stored normalized for dedup. */
  ref?: string | null;
}

export async function createTransaction(
  input: TransactionInput,
  meta: TxMeta = {}
): Promise<string> {
  const db = await getDb();
  const id = newId();
  const now = Date.now();
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `INSERT INTO transactions
         (id, profile_id, category_id, amount, type, timestamp, note, created_at, updated_at,
          source, raw_message_id, confidence, account_last4, excluded, account_id, reimbursement, ref)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        input.profileId,
        input.categoryId,
        input.amount,
        input.type,
        input.timestamp,
        input.note,
        now,
        now,
        meta.source ?? "MANUAL",
        meta.rawMessageId ?? null,
        meta.confidence ?? null,
        meta.accountLast4 ?? null,
        input.excluded ? 1 : 0,
        input.accountId ?? null,
        input.reimbursement ? 1 : 0,
        normalizeRef(meta.ref),
      ]
    );
    await setTxTags(db, id, input.tagNames);
  });
  return id;
}

export interface UpdateTxOptions {
  /**
   * Drops any split on this transaction (shares back to me). Set when the
   * amount changed, since the old shares no longer add up to the new total —
   * silently rescaling money owed to real people would be too clever.
   */
  clearSplit?: boolean;
}

export async function updateTransaction(
  id: string,
  input: TransactionInput,
  opts: UpdateTxOptions = {}
): Promise<void> {
  const db = await getDb();
  const now = Date.now();
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `UPDATE transactions
          SET profile_id = ?, category_id = ?, amount = ?, type = ?,
              timestamp = ?, note = ?, excluded = ?, account_id = ?,
              reimbursement = ?, updated_at = ?
        WHERE id = ?`,
      [
        input.profileId,
        input.categoryId,
        input.amount,
        input.type,
        input.timestamp,
        input.note,
        input.excluded ? 1 : 0,
        input.accountId ?? null,
        input.reimbursement ? 1 : 0,
        now,
        id,
      ]
    );
    if (opts.clearSplit) {
      await db.runAsync(
        "DELETE FROM transaction_splits WHERE transaction_id = ?",
        [id]
      );
      await db.runAsync("UPDATE transactions SET my_share = NULL WHERE id = ?", [
        id,
      ]);
    }
    // Replace the tag set wholesale — simplest correct "diff".
    await db.runAsync("DELETE FROM transaction_tags WHERE transaction_id = ?", [id]);
    await setTxTags(db, id, input.tagNames);
  });
}

/** Toggles whether a transaction counts toward totals. */
export async function setTransactionExcluded(id: string, excluded: boolean): Promise<void> {
  const db = await getDb();
  await db.runAsync("UPDATE transactions SET excluded = ?, updated_at = ? WHERE id = ?", [
    excluded ? 1 : 0,
    Date.now(),
    id,
  ]);
}

export async function deleteTransaction(id: string): Promise<void> {
  const db = await getDb();
  // Cascade removes junction rows.
  await db.runAsync("DELETE FROM transactions WHERE id = ?", [id]);
}

/**
 * Deletes all transactions, tags, splits, and captured SMS (keeps profiles,
 * categories, people, and automation settings), then reclaims the freed disk
 * space.
 *
 * SQLite never shrinks the file on its own — deleted rows just become reusable
 * free pages, and the deletes themselves first grow the WAL, so the on-disk
 * size can even tick *up* right after a delete. VACUUM rebuilds the file
 * compactly and the TRUNCATE checkpoint collapses the WAL back to zero. Both
 * must run outside a transaction.
 */
export async function wipeAllData(): Promise<void> {
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    await db.runAsync("DELETE FROM transaction_tags");
    await db.runAsync("DELETE FROM transaction_splits");
    await db.runAsync("DELETE FROM transactions");
    await db.runAsync("DELETE FROM tags");
    await db.runAsync("DELETE FROM raw_messages");
  });
  await db.execAsync("VACUUM;");
  await db.execAsync("PRAGMA wal_checkpoint(TRUNCATE);");
}

/**
 * Fills a transaction's empty fields from a later message about the same
 * payment (dedup enrichment). Only NULLs are written, so nothing the user set
 * or an earlier message provided is ever overwritten. The account resolver
 * runs only when the transaction has no account, so no stray account is
 * created for a payment that already has one.
 */
export async function fillTransactionGaps(
  id: string,
  gaps: {
    ref?: string | null;
    accountLast4?: string | null;
    note?: string | null;
    resolveAccountId?: () => Promise<string | null>;
  }
): Promise<void> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ account_id: string | null }>(
    "SELECT account_id FROM transactions WHERE id = ?",
    [id]
  );
  if (!row) return;
  const accountId =
    row.account_id == null && gaps.resolveAccountId
      ? await gaps.resolveAccountId()
      : null;
  await db.runAsync(
    `UPDATE transactions
        SET ref           = COALESCE(ref, ?),
            account_last4 = COALESCE(account_last4, ?),
            account_id    = COALESCE(account_id, ?),
            note          = CASE WHEN note IS NULL OR TRIM(note) = '' THEN ? ELSE note END
      WHERE id = ?`,
    [
      normalizeRef(gaps.ref),
      gaps.accountLast4 ?? null,
      accountId,
      gaps.note?.trim() || null,
      id,
    ]
  );
}

export async function countTransactions(): Promise<number> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ n: number }>(
    "SELECT COUNT(*) AS n FROM transactions"
  );
  return row?.n ?? 0;
}

/** Rows for CSV export: the joined transaction plus a pre-joined tag list. */
export async function getTransactionsForExport(
  profileId: string,
  startTs: number,
  endTs: number
): Promise<TransactionWithTags[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<TxJoinRow>(
    `${SELECT_TX}
      WHERE t.profile_id = ? AND t.timestamp >= ? AND t.timestamp < ?
      ORDER BY t.timestamp ASC`,
    [profileId, startTs, endTs]
  );
  const tagsById = await fetchTagsFor(db, rows.map((r) => r.id));
  return rows.map((r) => mapTx(r, tagsById.get(r.id) ?? []));
}

/** Every transaction for a profile (all time), oldest first — for a full export. */
export async function getAllTransactionsForExport(
  profileId: string
): Promise<TransactionWithTags[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<TxJoinRow>(
    `${SELECT_TX} WHERE t.profile_id = ? ORDER BY t.timestamp ASC`,
    [profileId]
  );
  const tagsById = await fetchTagsFor(db, rows.map((r) => r.id));
  return rows.map((r) => mapTx(r, tagsById.get(r.id) ?? []));
}

// --- internals ---------------------------------------------------------------

async function setTxTags(
  db: SQLiteDatabase,
  txId: string,
  tagNames: string[]
): Promise<void> {
  const seen = new Set<string>();
  for (const raw of tagNames) {
    const name = raw.trim();
    if (!name) continue;
    const tag = await findOrCreateTagOn(db, name);
    if (seen.has(tag.id)) continue;
    seen.add(tag.id);
    await db.runAsync(
      "INSERT OR IGNORE INTO transaction_tags (transaction_id, tag_id) VALUES (?, ?)",
      [txId, tag.id]
    );
  }
}

interface TagJoinRow {
  transaction_id: string;
  id: string;
  name: string;
  created_at: number;
}

async function fetchTagsFor(
  db: SQLiteDatabase,
  txIds: string[]
): Promise<Map<string, Tag[]>> {
  const map = new Map<string, Tag[]>();
  if (txIds.length === 0) return map;
  const placeholders = txIds.map(() => "?").join(", ");
  const rows = await db.getAllAsync<TagJoinRow>(
    `SELECT tt.transaction_id, tg.id, tg.name, tg.created_at
       FROM transaction_tags tt
       JOIN tags tg ON tg.id = tt.tag_id
      WHERE tt.transaction_id IN (${placeholders})
      ORDER BY tg.name COLLATE NOCASE ASC`,
    txIds
  );
  for (const r of rows) {
    const list = map.get(r.transaction_id) ?? [];
    list.push({ id: r.id, name: r.name, createdAt: r.created_at });
    map.set(r.transaction_id, list);
  }
  return map;
}

function escapeLike(s: string): string {
  return s.replace(/[\\%_]/g, (m) => `\\${m}`);
}

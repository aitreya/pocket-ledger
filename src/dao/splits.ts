import { getDb } from "@/db/client";
import { newId } from "@/lib/id";
import { applyPayment, isBalanced, lineOutstanding, toPaise } from "@/lib/split";
import type {
  SplitDraftEntry,
  SplitWithPerson,
  SplitWithTransaction,
  TransactionSplit,
} from "@/types";

interface SplitRow {
  id: string;
  transaction_id: string;
  person_id: string;
  amount: number;
  settled_amount: number;
  settled_at: number | null;
  created_at: number;
}

const mapSplit = (r: SplitRow): TransactionSplit => ({
  id: r.id,
  transactionId: r.transaction_id,
  personId: r.person_id,
  amount: r.amount,
  settledAmount: r.settled_amount,
  settledAt: r.settled_at,
  createdAt: r.created_at,
});

/** Every share on one transaction, with the person's name, mine excluded. */
export async function getSplitsForTransaction(
  txId: string
): Promise<SplitWithPerson[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<SplitRow & { person_name: string }>(
    `SELECT s.*, p.name AS person_name
       FROM transaction_splits s
       JOIN people p ON p.id = s.person_id
      WHERE s.transaction_id = ?
      ORDER BY p.name COLLATE NOCASE ASC`,
    [txId]
  );
  return rows.map((r) => ({ ...mapSplit(r), personName: r.person_name }));
}

/**
 * Writes a split: my share onto the transaction, everyone else's into
 * `transaction_splits`, in one SQLite transaction so the
 * `my_share + Σ splits = amount` invariant can never be observed half-applied.
 *
 * Existing lines are updated in place rather than replaced, which is what keeps
 * settlement history intact when a split is edited — deleting and reinserting
 * would silently mark a paid-back friend as owing again.
 *
 * Entries with a zero share are dropped (that person simply isn't in the split);
 * `personId: null` entries are ignored, since my share arrives via `myShare`.
 */
export async function saveSplit(
  txId: string,
  myShare: number,
  entries: SplitDraftEntry[]
): Promise<void> {
  const db = await getDb();
  const others = entries.filter((e) => e.personId && toPaise(e.amount) > 0);

  const tx = await db.getFirstAsync<{ amount: number }>(
    "SELECT amount FROM transactions WHERE id = ?",
    [txId]
  );
  if (!tx) throw new Error("Transaction not found");
  if (toPaise(myShare) < 0) {
    throw new Error("Your share can't be negative");
  }
  if (!isBalanced(tx.amount, [myShare, ...others.map((e) => e.amount)])) {
    throw new Error("Split shares must add up to the transaction amount");
  }
  if (!others.length) {
    await removeSplit(txId);
    return;
  }

  const now = Date.now();
  await db.withTransactionAsync(async () => {
    const existing = await db.getAllAsync<SplitRow>(
      "SELECT * FROM transaction_splits WHERE transaction_id = ?",
      [txId]
    );
    const keep = new Set<string>();

    for (const entry of others) {
      const personId = entry.personId!;
      keep.add(personId);
      const prior = existing.find((e) => e.person_id === personId);
      if (prior) {
        // Re-stamp settled_at against the new amount: raising someone's share
        // can re-open a line that was settled at the old, smaller amount.
        const settledAt =
          toPaise(prior.settled_amount) >= toPaise(entry.amount)
            ? (prior.settled_at ?? now)
            : null;
        await db.runAsync(
          "UPDATE transaction_splits SET amount = ?, settled_at = ? WHERE id = ?",
          [entry.amount, settledAt, prior.id]
        );
      } else {
        await db.runAsync(
          `INSERT INTO transaction_splits
             (id, transaction_id, person_id, amount, settled_amount, settled_at, created_at)
           VALUES (?, ?, ?, ?, 0, NULL, ?)`,
          [newId(), txId, personId, entry.amount, now]
        );
      }
    }

    for (const prior of existing) {
      if (!keep.has(prior.person_id)) {
        await db.runAsync("DELETE FROM transaction_splits WHERE id = ?", [
          prior.id,
        ]);
      }
    }

    await db.runAsync(
      "UPDATE transactions SET my_share = ?, updated_at = ? WHERE id = ?",
      [myShare, now, txId]
    );
  });
}

/** Drops the split entirely — the whole amount becomes mine again. */
export async function removeSplit(txId: string): Promise<void> {
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      "DELETE FROM transaction_splits WHERE transaction_id = ?",
      [txId]
    );
    await db.runAsync(
      "UPDATE transactions SET my_share = NULL, updated_at = ? WHERE id = ?",
      [Date.now(), txId]
    );
  });
}

/** One person's split history, oldest first (the order settlement applies in). */
export async function getSplitsForPerson(
  personId: string
): Promise<SplitWithTransaction[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<
    SplitRow & {
      tx_note: string | null;
      tx_amount: number;
      tx_timestamp: number;
      cat_name: string | null;
      cat_color: string | null;
      cat_icon: string | null;
    }
  >(
    `SELECT s.*,
            t.note      AS tx_note,
            t.amount    AS tx_amount,
            t.timestamp AS tx_timestamp,
            c.name      AS cat_name,
            c.color     AS cat_color,
            c.icon      AS cat_icon
       FROM transaction_splits s
       JOIN transactions t ON t.id = s.transaction_id
       LEFT JOIN categories c ON c.id = t.category_id
      WHERE s.person_id = ?
      ORDER BY t.timestamp ASC`,
    [personId]
  );
  return rows.map((r) => ({
    ...mapSplit(r),
    txNote: r.tx_note,
    txAmount: r.tx_amount,
    txTimestamp: r.tx_timestamp,
    txCategoryName: r.cat_name,
    txCategoryColor: r.cat_color,
    txCategoryIcon: r.cat_icon,
  }));
}

/** Total still owed to me across everyone. */
export async function getTotalOutstanding(): Promise<number> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ total: number | null }>(
    "SELECT SUM(MAX(amount - settled_amount, 0)) AS total FROM transaction_splits"
  );
  return row?.total ?? 0;
}

/** Settles one line by `amount`, or fully when `amount` is omitted. */
export async function settleLine(
  splitId: string,
  amount?: number
): Promise<void> {
  const db = await getDb();
  const row = await db.getFirstAsync<SplitRow>(
    "SELECT * FROM transaction_splits WHERE id = ?",
    [splitId]
  );
  if (!row) return;
  const line = { amount: row.amount, settledAmount: row.settled_amount };
  const pay = amount ?? lineOutstanding(line);
  const { updates } = applyPayment([{ id: row.id, ...line }], pay);
  if (!updates.length) return;
  const next = updates[0].settledAmount;
  await db.runAsync(
    "UPDATE transaction_splits SET settled_amount = ?, settled_at = ? WHERE id = ?",
    [next, toPaise(next) >= toPaise(row.amount) ? Date.now() : null, splitId]
  );
}

/**
 * Applies a payback from one person across their open lines, oldest first.
 * Returns the amount that couldn't be applied because it exceeded what they
 * owed — the caller surfaces that rather than silently banking an overpayment.
 */
export async function settlePerson(
  personId: string,
  amount: number
): Promise<{ leftover: number }> {
  const db = await getDb();
  const rows = await db.getAllAsync<SplitRow>(
    `SELECT s.* FROM transaction_splits s
       JOIN transactions t ON t.id = s.transaction_id
      WHERE s.person_id = ? AND s.settled_amount < s.amount
      ORDER BY t.timestamp ASC`,
    [personId]
  );
  const { updates, leftover } = applyPayment(
    rows.map((r) => ({
      id: r.id,
      amount: r.amount,
      settledAmount: r.settled_amount,
    })),
    amount
  );
  if (updates.length) {
    const now = Date.now();
    await db.withTransactionAsync(async () => {
      for (const u of updates) {
        const row = rows.find((r) => r.id === u.id)!;
        await db.runAsync(
          "UPDATE transaction_splits SET settled_amount = ?, settled_at = ? WHERE id = ?",
          [
            u.settledAmount,
            toPaise(u.settledAmount) >= toPaise(row.amount) ? now : null,
            u.id,
          ]
        );
      }
    });
  }
  return { leftover };
}

/** Re-opens a line (undo for a mistaken settle). */
export async function unsettleLine(splitId: string): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    "UPDATE transaction_splits SET settled_amount = 0, settled_at = NULL WHERE id = ?",
    [splitId]
  );
}

/** Re-opens every line for a person. */
export async function unsettlePerson(personId: string): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    "UPDATE transaction_splits SET settled_amount = 0, settled_at = NULL WHERE person_id = ?",
    [personId]
  );
}

/**
 * Flags a CREDIT as someone paying me back, so the totals stop counting it as
 * income. The expense it repays was already reduced to my share, so counting
 * the payback as income would double-count it in `net`.
 */
export async function setReimbursement(
  txId: string,
  value: boolean
): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    "UPDATE transactions SET reimbursement = ?, updated_at = ? WHERE id = ?",
    [value ? 1 : 0, Date.now(), txId]
  );
}

export interface CreditCandidate {
  id: string;
  amount: number;
  note: string | null;
  timestamp: number;
}

/**
 * Recent CREDITs not already flagged as reimbursements — the shortlist shown
 * when settling, so the user can point at the actual payback that landed in
 * their account instead of hunting for it in the ledger.
 */
export async function listReimbursementCandidates(
  sinceDays = 90,
  limit = 25
): Promise<CreditCandidate[]> {
  const db = await getDb();
  const since = Date.now() - sinceDays * 86_400_000;
  const rows = await db.getAllAsync<{
    id: string;
    amount: number;
    note: string | null;
    timestamp: number;
  }>(
    `SELECT id, amount, note, timestamp
       FROM transactions
      WHERE type = 'CREDIT' AND reimbursement = 0 AND timestamp >= ?
      ORDER BY timestamp DESC
      LIMIT ?`,
    [since, limit]
  );
  return rows;
}

import { bucketByDay } from "@/lib/pace";
import { getDb } from "@/db/client";
import type { CategorySpend, MonthlyTotals } from "@/types";

/**
 * Split-aware spend: `my_share` when the transaction is split, the full amount
 * otherwise. The ledger still displays `amount` (what actually left the
 * account) — only totals and category spend narrow to my share.
 */
const MY_SHARE = "COALESCE(t.my_share, t.amount)";

/**
 * Rows that count toward totals: not manually excluded, and not a reimbursement
 * (someone paying back their share of a split isn't income — the expense was
 * already reduced to my share, so counting the payback would double it).
 */
const COUNTED = "t.excluded = 0 AND t.reimbursement = 0";

/** Income (CREDIT), expense (DEBIT) and net for a profile within [startTs, endTs). */
export async function getMonthlyTotals(
  profileId: string,
  startTs: number,
  endTs: number
): Promise<MonthlyTotals> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ type: string; total: number }>(
    `SELECT t.type AS type, SUM(${MY_SHARE}) AS total
       FROM transactions t
      WHERE t.profile_id = ? AND t.timestamp >= ? AND t.timestamp < ?
        AND ${COUNTED}
      GROUP BY t.type`,
    [profileId, startTs, endTs]
  );
  let income = 0;
  let expense = 0;
  for (const r of rows) {
    if (r.type === "CREDIT") income = r.total ?? 0;
    else if (r.type === "DEBIT") expense = r.total ?? 0;
  }
  return { income, expense, net: income - expense };
}

/**
 * Counted DEBIT spend (your share) per local calendar day in [startTs, endTs).
 * Index 0 is the day containing `startTs`. Bucketing happens in JS so days
 * follow the device time zone.
 */
export async function getDailySpend(
  profileId: string,
  startTs: number,
  endTs: number
): Promise<number[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ ts: number; amount: number }>(
    `SELECT t.timestamp AS ts, ${MY_SHARE} AS amount
       FROM transactions t
      WHERE t.profile_id = ? AND t.type = 'DEBIT'
        AND t.timestamp >= ? AND t.timestamp < ?
        AND ${COUNTED}`,
    [profileId, startTs, endTs]
  );
  return bucketByDay(rows, startTs, endTs);
}

/** DEBIT spend grouped by category (incl. Uncategorized), highest first. */
export async function getSpendByCategory(
  profileId: string,
  startTs: number,
  endTs: number
): Promise<CategorySpend[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{
    category_id: string | null;
    name: string | null;
    color: string | null;
    icon: string | null;
    total: number;
  }>(
    `SELECT t.category_id AS category_id,
            c.name  AS name,
            c.color AS color,
            c.icon  AS icon,
            SUM(${MY_SHARE}) AS total
       FROM transactions t
       LEFT JOIN categories c ON c.id = t.category_id
      WHERE t.profile_id = ? AND t.type = 'DEBIT'
        AND t.timestamp >= ? AND t.timestamp < ?
        AND ${COUNTED}
      GROUP BY t.category_id
      ORDER BY total DESC`,
    [profileId, startTs, endTs]
  );
  return rows.map((r) => ({
    categoryId: r.category_id,
    name: r.name ?? "Uncategorized",
    color: r.color,
    icon: r.icon,
    total: r.total ?? 0,
  }));
}

/** Min/max transaction timestamps (drives the month switcher bounds). */
export async function getMonthRange(
  profileId?: string
): Promise<{ minTs: number | null; maxTs: number | null }> {
  const db = await getDb();
  const row = profileId
    ? await db.getFirstAsync<{ minTs: number | null; maxTs: number | null }>(
        "SELECT MIN(timestamp) AS minTs, MAX(timestamp) AS maxTs FROM transactions WHERE profile_id = ?",
        [profileId]
      )
    : await db.getFirstAsync<{ minTs: number | null; maxTs: number | null }>(
        "SELECT MIN(timestamp) AS minTs, MAX(timestamp) AS maxTs FROM transactions"
      );
  return { minTs: row?.minTs ?? null, maxTs: row?.maxTs ?? null };
}

import { getDb } from "@/db/client";

export interface BatchSuggestion {
  /** The merchant label (the transaction title shared across the rows). */
  merchant: string;
  count: number;
}

const SNOOZE_PREFIX = "suggest:snooze:";
const SNOOZE_MS = 30 * 24 * 60 * 60 * 1000;
const WINDOW_MS = 60 * 24 * 60 * 60 * 1000;

/**
 * Surfaces a merchant the user keeps leaving uncategorized: ≥3 AUTO rows in the
 * last 60 days sharing a title, with no category. Skips merchants snoozed within
 * the last 30 days. Returns the strongest candidate, or null. Grouping is by the
 * transaction title (note) — no JSON parsing needed.
 */
export async function findBatchSuggestion(): Promise<BatchSuggestion | null> {
  const db = await getDb();
  const since = Date.now() - WINDOW_MS;
  const rows = await db.getAllAsync<{ merchant: string; n: number }>(
    `SELECT note AS merchant, COUNT(*) AS n
       FROM transactions
      WHERE source = 'AUTO' AND category_id IS NULL
        AND note IS NOT NULL AND TRIM(note) <> ''
        AND timestamp >= ?
      GROUP BY note COLLATE NOCASE
      HAVING n >= 3
      ORDER BY n DESC`,
    [since]
  );
  const now = Date.now();
  for (const r of rows) {
    const snoozed = await db.getFirstAsync<{ value: string }>(
      "SELECT value FROM app_kv WHERE key = ?",
      [SNOOZE_PREFIX + r.merchant.toLowerCase()]
    );
    if (snoozed && Number(snoozed.value) > now) continue;
    return { merchant: r.merchant, count: r.n };
  }
  return null;
}

/** Suppresses a merchant's suggestion for 30 days. */
export async function snoozeSuggestion(merchant: string): Promise<void> {
  const db = await getDb();
  await db.runAsync("INSERT OR REPLACE INTO app_kv (key, value) VALUES (?, ?)", [
    SNOOZE_PREFIX + merchant.toLowerCase(),
    String(Date.now() + SNOOZE_MS),
  ]);
}

import type { SQLiteDatabase } from "expo-sqlite";
import { getDb } from "@/db/client";
import { newId } from "@/lib/id";
import type { ImportRow } from "@/lib/csvImport";
import { findOrCreateTagOn } from "./tags";

export interface ImportOptions {
  profileId: string;
  /** Skip rows that duplicate an existing transaction (default true). */
  skipDuplicates: boolean;
}

export interface ImportSummary {
  imported: number;
  /** Rows skipped because they duplicated an existing/earlier row. */
  skipped: number;
  /** Names of categories created during this import. */
  createdCategories: string[];
}

/** Composite identity for a transaction lacking a source id. */
const compositeKey = (
  timestamp: number,
  amount: number,
  type: string,
  note: string | null
): string =>
  `c:${timestamp}|${amount.toFixed(2)}|${type}|${(note ?? "").trim().toLowerCase()}`;

const rowKey = (r: ImportRow): string =>
  r.sourceId ? `id:${r.sourceId}` : compositeKey(r.timestamp, r.amount, r.type, r.note);

async function resolveCategoryId(
  db: SQLiteDatabase,
  name: string,
  cache: Map<string, string>,
  created: string[]
): Promise<string> {
  const trimmed = name.trim();
  const norm = trimmed.toLowerCase();
  const cached = cache.get(norm);
  if (cached) return cached;

  const row = await db.getFirstAsync<{ id: string }>(
    "SELECT id FROM categories WHERE name = ? COLLATE NOCASE LIMIT 1",
    [trimmed]
  );
  let id = row?.id;
  if (!id) {
    id = newId();
    await db.runAsync(
      "INSERT INTO categories (id, name, color, icon, created_at) VALUES (?, ?, NULL, NULL, ?)",
      [id, trimmed, Date.now()]
    );
    created.push(trimmed);
  }
  cache.set(norm, id);
  return id;
}

/**
 * Imports parsed rows into one profile as MANUAL transactions, inside a single
 * DB transaction. Categories are matched case-insensitively and created on
 * demand; tags are find-or-created and linked. Duplicates are detected by
 * source id (app backups) or a timestamp+amount+type+note key — both against
 * existing rows and earlier rows in the same file. Accounts are not imported.
 */
export async function importTransactions(
  rows: ImportRow[],
  { profileId, skipDuplicates }: ImportOptions
): Promise<ImportSummary> {
  const db = await getDb();

  const seen = new Set<string>();
  if (skipDuplicates) {
    const existing = await db.getAllAsync<{
      id: string;
      timestamp: number;
      amount: number;
      type: string;
      note: string | null;
    }>(
      "SELECT id, timestamp, amount, type, note FROM transactions WHERE profile_id = ?",
      [profileId]
    );
    for (const e of existing) {
      seen.add(`id:${e.id}`);
      seen.add(compositeKey(e.timestamp, e.amount, e.type, e.note));
    }
  }

  const catCache = new Map<string, string>();
  const createdCategories: string[] = [];
  let imported = 0;
  let skipped = 0;
  const now = Date.now();

  await db.withTransactionAsync(async () => {
    for (const row of rows) {
      if (skipDuplicates) {
        const key = rowKey(row);
        if (seen.has(key)) {
          skipped += 1;
          continue;
        }
        seen.add(key);
        // Also block a later composite-equal row even if this one had an id.
        seen.add(compositeKey(row.timestamp, row.amount, row.type, row.note));
      }

      const categoryId = row.categoryName
        ? await resolveCategoryId(db, row.categoryName, catCache, createdCategories)
        : null;

      const id = newId();
      await db.runAsync(
        `INSERT INTO transactions
           (id, profile_id, category_id, amount, type, timestamp, note, created_at, updated_at,
            source, raw_message_id, confidence, account_last4, excluded, account_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'MANUAL', NULL, NULL, NULL, ?, NULL)`,
        [
          id,
          profileId,
          categoryId,
          row.amount,
          row.type,
          row.timestamp,
          row.note,
          now,
          now,
          row.excluded ? 1 : 0,
        ]
      );

      const linked = new Set<string>();
      for (const raw of row.tagNames) {
        const name = raw.trim();
        if (!name) continue;
        const tag = await findOrCreateTagOn(db, name);
        if (linked.has(tag.id)) continue;
        linked.add(tag.id);
        await db.runAsync(
          "INSERT OR IGNORE INTO transaction_tags (transaction_id, tag_id) VALUES (?, ?)",
          [id, tag.id]
        );
      }

      imported += 1;
    }
  });

  return { imported, skipped, createdCategories };
}

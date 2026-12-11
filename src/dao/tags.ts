import type { SQLiteDatabase } from "expo-sqlite";
import { getDb } from "@/db/client";
import { newId } from "@/lib/id";
import type { Tag, TagWithUsage } from "@/types";

interface TagRow {
  id: string;
  name: string;
  created_at: number;
}

const mapTag = (r: TagRow): Tag => ({
  id: r.id,
  name: r.name,
  createdAt: r.created_at,
});

export async function listTags(): Promise<Tag[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<TagRow>(
    "SELECT * FROM tags ORDER BY name COLLATE NOCASE ASC"
  );
  return rows.map(mapTag);
}

export async function listTagsWithUsage(): Promise<TagWithUsage[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<TagRow & { usage_count: number }>(
    `SELECT tg.*, COUNT(tt.transaction_id) AS usage_count
       FROM tags tg
       LEFT JOIN transaction_tags tt ON tt.tag_id = tg.id
      GROUP BY tg.id
      ORDER BY tg.name COLLATE NOCASE ASC`
  );
  return rows.map((r) => ({ ...mapTag(r), usageCount: r.usage_count }));
}

/** Autocomplete: prefix-first matches, capped. */
export async function searchTags(query: string, limit = 20): Promise<Tag[]> {
  const db = await getDb();
  const q = query.trim();
  if (!q) return listTags().then((t) => t.slice(0, limit));
  const rows = await db.getAllAsync<TagRow>(
    `SELECT * FROM tags
      WHERE name LIKE ? ESCAPE '\\'
      ORDER BY name COLLATE NOCASE ASC
      LIMIT ?`,
    [`%${escapeLike(q)}%`, limit]
  );
  return rows.map(mapTag);
}

/** Resolves tag ids to their names (for headless commits using a route's tag ids). */
export async function getTagNamesByIds(ids: string[]): Promise<string[]> {
  if (ids.length === 0) return [];
  const db = await getDb();
  const placeholders = ids.map(() => "?").join(", ");
  const rows = await db.getAllAsync<{ name: string }>(
    `SELECT name FROM tags WHERE id IN (${placeholders})`,
    ids
  );
  return rows.map((r) => r.name);
}

/** Resolves a tag by name (case-insensitive), creating it if absent. */
export async function findOrCreateTag(name: string): Promise<Tag> {
  const db = await getDb();
  return findOrCreateTagOn(db, name);
}

/** Same as findOrCreateTag but on a supplied connection (use inside a transaction). */
export async function findOrCreateTagOn(
  db: SQLiteDatabase,
  name: string
): Promise<Tag> {
  const trimmed = name.trim();
  // NOCASE collation on the column makes this match case-insensitively.
  const existing = await db.getFirstAsync<TagRow>(
    "SELECT * FROM tags WHERE name = ? LIMIT 1",
    [trimmed]
  );
  if (existing) return mapTag(existing);
  const id = newId();
  const now = Date.now();
  await db.runAsync(
    "INSERT INTO tags (id, name, created_at) VALUES (?, ?, ?)",
    [id, trimmed, now]
  );
  return { id, name: trimmed, createdAt: now };
}

export async function renameTag(id: string, name: string): Promise<void> {
  const db = await getDb();
  await db.runAsync("UPDATE tags SET name = ? WHERE id = ?", [name.trim(), id]);
}

/**
 * Merges `sourceId` into `targetId`: re-points every transaction tagged with
 * source onto target (skipping rows already tagged target), then deletes source.
 */
export async function mergeTags(
  sourceId: string,
  targetId: string
): Promise<void> {
  if (sourceId === targetId) return;
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `INSERT OR IGNORE INTO transaction_tags (transaction_id, tag_id)
       SELECT transaction_id, ? FROM transaction_tags WHERE tag_id = ?`,
      [targetId, sourceId]
    );
    // Cascade clears any leftover source junction rows.
    await db.runAsync("DELETE FROM tags WHERE id = ?", [sourceId]);
  });
}

export async function deleteTag(id: string): Promise<void> {
  const db = await getDb();
  await db.runAsync("DELETE FROM tags WHERE id = ?", [id]);
}

function escapeLike(s: string): string {
  return s.replace(/[\\%_]/g, (m) => `\\${m}`);
}

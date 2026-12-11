import { getDb } from "@/db/client";
import { newId } from "@/lib/id";
import type { Category, CategoryWithUsage } from "@/types";

interface CategoryRow {
  id: string;
  name: string;
  color: string | null;
  icon: string | null;
  created_at: number;
}

const mapCategory = (r: CategoryRow): Category => ({
  id: r.id,
  name: r.name,
  color: r.color,
  icon: r.icon,
  createdAt: r.created_at,
});

export async function listCategories(): Promise<Category[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<CategoryRow>(
    "SELECT * FROM categories ORDER BY name COLLATE NOCASE ASC"
  );
  return rows.map(mapCategory);
}

/** Category id for an exact (case-insensitive) name, or null. Used by UPI-class defaults. */
export async function getCategoryIdByName(name: string): Promise<string | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ id: string }>(
    "SELECT id FROM categories WHERE name = ? COLLATE NOCASE LIMIT 1",
    [name]
  );
  return row?.id ?? null;
}

export async function listCategoriesWithUsage(): Promise<CategoryWithUsage[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<CategoryRow & { usage_count: number }>(
    `SELECT c.*, COUNT(t.id) AS usage_count
       FROM categories c
       LEFT JOIN transactions t ON t.category_id = c.id
      GROUP BY c.id
      ORDER BY c.name COLLATE NOCASE ASC`
  );
  return rows.map((r) => ({ ...mapCategory(r), usageCount: r.usage_count }));
}

export async function createCategory(
  name: string,
  color?: string | null,
  icon?: string | null
): Promise<Category> {
  const db = await getDb();
  const id = newId();
  const now = Date.now();
  const trimmed = name.trim();
  await db.runAsync(
    "INSERT INTO categories (id, name, color, icon, created_at) VALUES (?, ?, ?, ?, ?)",
    [id, trimmed, color ?? null, icon ?? null, now]
  );
  return { id, name: trimmed, color: color ?? null, icon: icon ?? null, createdAt: now };
}

export async function updateCategory(
  id: string,
  fields: { name?: string; color?: string | null; icon?: string | null }
): Promise<void> {
  const db = await getDb();
  const sets: string[] = [];
  const params: (string | null)[] = [];
  if (fields.name !== undefined) {
    sets.push("name = ?");
    params.push(fields.name.trim());
  }
  if (fields.color !== undefined) {
    sets.push("color = ?");
    params.push(fields.color);
  }
  if (fields.icon !== undefined) {
    sets.push("icon = ?");
    params.push(fields.icon);
  }
  if (sets.length === 0) return;
  params.push(id);
  await db.runAsync(`UPDATE categories SET ${sets.join(", ")} WHERE id = ?`, params);
}

/** Deletes a category; its transactions become Uncategorized (ON DELETE SET NULL). */
export async function deleteCategory(id: string): Promise<void> {
  const db = await getDb();
  await db.runAsync("DELETE FROM categories WHERE id = ?", [id]);
}

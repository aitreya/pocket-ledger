import { getDb } from "@/db/client";
import { newId } from "@/lib/id";
import type { Profile } from "@/types";

interface ProfileRow {
  id: string;
  name: string;
  is_default: number;
  created_at: number;
}

const mapProfile = (r: ProfileRow): Profile => ({
  id: r.id,
  name: r.name,
  isDefault: r.is_default === 1,
  createdAt: r.created_at,
});

export async function listProfiles(): Promise<Profile[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<ProfileRow>(
    "SELECT * FROM profiles ORDER BY is_default DESC, name COLLATE NOCASE ASC"
  );
  return rows.map(mapProfile);
}

export async function getDefaultProfile(): Promise<Profile | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<ProfileRow>(
    "SELECT * FROM profiles ORDER BY is_default DESC, created_at ASC LIMIT 1"
  );
  return row ? mapProfile(row) : null;
}

export async function createProfile(name: string): Promise<Profile> {
  const db = await getDb();
  const trimmed = name.trim();
  const id = newId();
  const now = Date.now();
  const existing = await db.getFirstAsync<{ n: number }>(
    "SELECT COUNT(*) AS n FROM profiles"
  );
  const isDefault = (existing?.n ?? 0) === 0 ? 1 : 0;
  await db.runAsync(
    "INSERT INTO profiles (id, name, is_default, created_at) VALUES (?, ?, ?, ?)",
    [id, trimmed, isDefault, now]
  );
  return { id, name: trimmed, isDefault: isDefault === 1, createdAt: now };
}

export async function renameProfile(id: string, name: string): Promise<void> {
  const db = await getDb();
  await db.runAsync("UPDATE profiles SET name = ? WHERE id = ?", [
    name.trim(),
    id,
  ]);
}

/** Marks `id` as the sole default profile. */
export async function setDefaultProfile(id: string): Promise<void> {
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    await db.runAsync("UPDATE profiles SET is_default = 0");
    await db.runAsync("UPDATE profiles SET is_default = 1 WHERE id = ?", [id]);
  });
}

/**
 * Deletes a profile. Throws if it still has transactions (FK RESTRICT) or if it
 * is the only profile. If the deleted profile was the default, promotes another.
 */
export async function deleteProfile(id: string): Promise<void> {
  const db = await getDb();
  const total = await db.getFirstAsync<{ n: number }>(
    "SELECT COUNT(*) AS n FROM profiles"
  );
  if ((total?.n ?? 0) <= 1) {
    throw new Error("Can't delete your only profile.");
  }
  await db.withTransactionAsync(async () => {
    // RESTRICT throws here if transactions still reference this profile.
    await db.runAsync("DELETE FROM profiles WHERE id = ?", [id]);
    const remainingDefault = await db.getFirstAsync<{ n: number }>(
      "SELECT COUNT(*) AS n FROM profiles WHERE is_default = 1"
    );
    if ((remainingDefault?.n ?? 0) === 0) {
      await db.runAsync(
        "UPDATE profiles SET is_default = 1 WHERE id = (SELECT id FROM profiles ORDER BY created_at ASC LIMIT 1)"
      );
    }
  });
}

import type { SQLiteDatabase } from "expo-sqlite";
import { getDb } from "@/db/client";
import { newId } from "@/lib/id";
import type { Person, PersonWithStats } from "@/types";

interface PersonRow {
  id: string;
  name: string;
  phone: string | null;
  note: string | null;
  created_at: number;
}

const mapPerson = (r: PersonRow): Person => ({
  id: r.id,
  name: r.name,
  phone: r.phone,
  note: r.note,
  createdAt: r.created_at,
});

export async function listPeople(): Promise<Person[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<PersonRow>(
    "SELECT * FROM people ORDER BY name COLLATE NOCASE ASC"
  );
  return rows.map(mapPerson);
}

/**
 * Everyone you've split with, plus their balances. Outstanding is summed over
 * open lines only; `lifetime` covers every line ever, which is what makes a
 * fully-settled person still worth showing (collapsed) instead of vanishing.
 */
export async function listPeopleWithStats(): Promise<PersonWithStats[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<
    PersonRow & { outstanding: number | null; open_count: number; lifetime: number | null }
  >(
    `SELECT p.*,
            SUM(MAX(s.amount - s.settled_amount, 0))        AS outstanding,
            SUM(CASE WHEN s.settled_amount < s.amount THEN 1 ELSE 0 END) AS open_count,
            SUM(s.amount)                                   AS lifetime
       FROM people p
       LEFT JOIN transaction_splits s ON s.person_id = p.id
      GROUP BY p.id
      ORDER BY outstanding DESC, p.name COLLATE NOCASE ASC`
  );
  return rows.map((r) => ({
    ...mapPerson(r),
    outstanding: r.outstanding ?? 0,
    openCount: r.open_count ?? 0,
    lifetime: r.lifetime ?? 0,
  }));
}

export async function getPerson(id: string): Promise<Person | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<PersonRow>(
    "SELECT * FROM people WHERE id = ?",
    [id]
  );
  return row ? mapPerson(row) : null;
}

export async function getPersonWithStats(
  id: string
): Promise<PersonWithStats | null> {
  const all = await listPeopleWithStats();
  return all.find((p) => p.id === id) ?? null;
}

/** Autocomplete for the person picker — substring match, capped. */
export async function searchPeople(
  query: string,
  limit = 20
): Promise<Person[]> {
  const q = query.trim();
  if (!q) return (await listPeople()).slice(0, limit);
  const db = await getDb();
  const rows = await db.getAllAsync<PersonRow>(
    `SELECT * FROM people
      WHERE name LIKE ? ESCAPE '\\'
      ORDER BY name COLLATE NOCASE ASC
      LIMIT ?`,
    [`%${escapeLike(q)}%`, limit]
  );
  return rows.map(mapPerson);
}

export async function createPerson(input: {
  name: string;
  phone?: string | null;
  note?: string | null;
}): Promise<Person> {
  const db = await getDb();
  return createPersonOn(db, input);
}

/** Same as createPerson but on a supplied connection (use inside a transaction). */
export async function createPersonOn(
  db: SQLiteDatabase,
  input: { name: string; phone?: string | null; note?: string | null }
): Promise<Person> {
  const name = input.name.trim();
  const id = newId();
  const now = Date.now();
  await db.runAsync(
    "INSERT INTO people (id, name, phone, note, created_at) VALUES (?, ?, ?, ?, ?)",
    [id, name, input.phone ?? null, input.note ?? null, now]
  );
  return { id, name, phone: input.phone ?? null, note: input.note ?? null, createdAt: now };
}

/**
 * Resolves a person by name (case-insensitive via the column's NOCASE
 * collation), creating them if absent — lets the split editor accept a typed
 * name with no separate "add person" step.
 */
export async function findOrCreatePerson(name: string): Promise<Person> {
  const db = await getDb();
  const trimmed = name.trim();
  const existing = await db.getFirstAsync<PersonRow>(
    "SELECT * FROM people WHERE name = ? LIMIT 1",
    [trimmed]
  );
  if (existing) return mapPerson(existing);
  return createPersonOn(db, { name: trimmed });
}

export async function updatePerson(
  id: string,
  patch: { name?: string; phone?: string | null; note?: string | null }
): Promise<void> {
  const db = await getDb();
  const sets: string[] = [];
  const params: (string | null)[] = [];
  if (patch.name !== undefined) {
    sets.push("name = ?");
    params.push(patch.name.trim());
  }
  if (patch.phone !== undefined) {
    sets.push("phone = ?");
    params.push(patch.phone);
  }
  if (patch.note !== undefined) {
    sets.push("note = ?");
    params.push(patch.note);
  }
  if (!sets.length) return;
  await db.runAsync(`UPDATE people SET ${sets.join(", ")} WHERE id = ?`, [
    ...params,
    id,
  ]);
}

/**
 * Deletes a person and absorbs their shares back into my own, so no money goes
 * missing from the totals. There's deliberately no plain `deletePerson`: the FK
 * cascade would drop their split rows while leaving `my_share` below `amount`,
 * and spending would under-report forever with nothing left to explain the gap.
 */
export async function deletePersonAndRebalance(id: string): Promise<void> {
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    const affected = await db.getAllAsync<{ transaction_id: string; amount: number }>(
      "SELECT transaction_id, amount FROM transaction_splits WHERE person_id = ?",
      [id]
    );
    for (const row of affected) {
      await db.runAsync(
        `UPDATE transactions
            SET my_share = MIN(amount, COALESCE(my_share, amount) + ?),
                updated_at = ?
          WHERE id = ?`,
        [row.amount, Date.now(), row.transaction_id]
      );
    }
    await db.runAsync("DELETE FROM people WHERE id = ?", [id]);
    // A transaction whose only splits belonged to this person is whole again.
    await db.runAsync(
      `UPDATE transactions
          SET my_share = NULL
        WHERE my_share IS NOT NULL
          AND NOT EXISTS (
            SELECT 1 FROM transaction_splits s WHERE s.transaction_id = transactions.id
          )`
    );
  });
}

function escapeLike(s: string): string {
  return s.replace(/[\\%_]/g, (m) => `\\${m}`);
}

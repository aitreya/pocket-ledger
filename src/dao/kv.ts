import { getDb } from "@/db/client";

/** Tiny key-value store (app_kv) for ingestion bookmarks + automation settings. */
export async function kvGet(key: string): Promise<string | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ value: string | null }>(
    "SELECT value FROM app_kv WHERE key = ?",
    [key]
  );
  return row?.value ?? null;
}

export async function kvSet(key: string, value: string): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    "INSERT INTO app_kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    [key, value]
  );
}

export async function kvGetNumber(key: string, fallback: number): Promise<number> {
  const v = await kvGet(key);
  if (v == null) return fallback;
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

export async function kvGetBool(key: string, fallback: boolean): Promise<boolean> {
  const v = await kvGet(key);
  return v == null ? fallback : v === "1";
}

export async function kvSetBool(key: string, value: boolean): Promise<void> {
  await kvSet(key, value ? "1" : "0");
}

export async function kvDelete(key: string): Promise<void> {
  const db = await getDb();
  await db.runAsync("DELETE FROM app_kv WHERE key = ?", [key]);
}

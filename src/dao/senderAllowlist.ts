import { getDb } from "@/db/client";
import { newId } from "@/lib/id";
import type { Channel, SenderAllowEntry } from "@/types";

interface AllowRow {
  id: string;
  pattern: string;
  label: string | null;
  enabled: number;
  channel: Channel | null;
}

const map = (r: AllowRow): SenderAllowEntry => ({
  id: r.id,
  pattern: r.pattern,
  label: r.label,
  enabled: r.enabled === 1,
  channel: r.channel ?? "SMS",
});

export async function listAllowlist(): Promise<SenderAllowEntry[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<AllowRow>(
    "SELECT * FROM sender_allowlist ORDER BY pattern COLLATE NOCASE ASC"
  );
  return rows.map(map);
}

export async function addAllowEntry(
  pattern: string,
  label?: string,
  channel: Channel = "SMS"
): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    "INSERT OR IGNORE INTO sender_allowlist (id, pattern, label, enabled, channel) VALUES (?, ?, ?, 1, ?)",
    [newId(), pattern.trim(), label?.trim() || null, channel]
  );
}

export async function removeAllowEntry(id: string): Promise<void> {
  const db = await getDb();
  await db.runAsync("DELETE FROM sender_allowlist WHERE id = ?", [id]);
}

export async function setAllowEnabled(
  id: string,
  enabled: boolean
): Promise<void> {
  const db = await getDb();
  await db.runAsync("UPDATE sender_allowlist SET enabled = ? WHERE id = ?", [
    enabled ? 1 : 0,
    id,
  ]);
}

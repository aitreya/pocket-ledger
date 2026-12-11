import { getDb } from "@/db/client";
import { newId } from "@/lib/id";
import type { ParsingRule, ParsingRuleSource, RuleChannel, TxTypeMode } from "@/types";

interface RuleRow {
  id: string;
  label: string;
  sender_pattern: string | null;
  body_pattern: string;
  flags: string;
  type_mode: TxTypeMode;
  merchant_const: string | null;
  date_formats: string | null;
  channel: RuleChannel | null;
  priority: number;
  source: ParsingRuleSource;
  enabled: number;
  hit_count: number;
  created_at: number;
}

function parseFormats(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const v = JSON.parse(raw);
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

const map = (r: RuleRow): ParsingRule => ({
  id: r.id,
  label: r.label,
  senderPattern: r.sender_pattern,
  bodyPattern: r.body_pattern,
  flags: r.flags,
  typeMode: r.type_mode,
  merchantConst: r.merchant_const,
  dateFormats: parseFormats(r.date_formats),
  channel: r.channel ?? "SMS",
  priority: r.priority,
  source: r.source,
  enabled: r.enabled === 1,
  hitCount: r.hit_count,
  createdAt: r.created_at,
});

export interface ParsingRuleInput {
  label: string;
  senderPattern: string | null;
  bodyPattern: string;
  flags: string;
  typeMode: TxTypeMode;
  merchantConst: string | null;
  dateFormats: string[];
  /** Defaults to SMS. */
  channel?: RuleChannel;
  priority: number;
}

/** All rules, highest priority first (matching order), then oldest. */
export async function listParsingRules(): Promise<ParsingRule[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<RuleRow>(
    "SELECT * FROM parsing_rules ORDER BY priority DESC, created_at ASC"
  );
  return rows.map(map);
}

/** Enabled rules only, in matching order. */
export async function listEnabledParsingRules(): Promise<ParsingRule[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<RuleRow>(
    "SELECT * FROM parsing_rules WHERE enabled = 1 ORDER BY priority DESC, created_at ASC"
  );
  return rows.map(map);
}

export async function getParsingRule(id: string): Promise<ParsingRule | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<RuleRow>(
    "SELECT * FROM parsing_rules WHERE id = ?",
    [id]
  );
  return row ? map(row) : null;
}

export async function createParsingRule(input: ParsingRuleInput): Promise<string> {
  const db = await getDb();
  const id = newId();
  await db.runAsync(
    `INSERT INTO parsing_rules
       (id, label, sender_pattern, body_pattern, flags, type_mode, merchant_const,
        date_formats, channel, priority, source, enabled, hit_count, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'USER', 1, 0, ?)`,
    [
      id,
      input.label.trim() || "Untitled rule",
      input.senderPattern?.trim() || null,
      input.bodyPattern,
      input.flags || "i",
      input.typeMode,
      input.merchantConst?.trim() || null,
      JSON.stringify(input.dateFormats),
      input.channel ?? "SMS",
      input.priority,
      Date.now(),
    ]
  );
  return id;
}

export async function updateParsingRule(
  id: string,
  input: ParsingRuleInput
): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `UPDATE parsing_rules
        SET label = ?, sender_pattern = ?, body_pattern = ?, flags = ?,
            type_mode = ?, merchant_const = ?, date_formats = ?, channel = ?,
            priority = ?
      WHERE id = ?`,
    [
      input.label.trim() || "Untitled rule",
      input.senderPattern?.trim() || null,
      input.bodyPattern,
      input.flags || "i",
      input.typeMode,
      input.merchantConst?.trim() || null,
      JSON.stringify(input.dateFormats),
      input.channel ?? "SMS",
      input.priority,
      id,
    ]
  );
}

export async function setParsingRuleEnabled(
  id: string,
  enabled: boolean
): Promise<void> {
  const db = await getDb();
  await db.runAsync("UPDATE parsing_rules SET enabled = ? WHERE id = ?", [
    enabled ? 1 : 0,
    id,
  ]);
}

export async function deleteParsingRule(id: string): Promise<void> {
  const db = await getDb();
  await db.runAsync("DELETE FROM parsing_rules WHERE id = ?", [id]);
}

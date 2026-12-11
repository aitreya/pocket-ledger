import type { SQLiteDatabase } from "expo-sqlite";
import { newId } from "@/lib/id";
import type { SeedRule } from "./seedParsingRules";

/**
 * One-shot flag so this also retrofits installs whose
 * sender_allowlist/parsing_rules tables are already non-empty.
 */
const FLAG = "seed:onecardBank:done";

const AMT = "[\\d,]+(?:\\.\\d+)?";

const SENDER_PATTERNS = ["*ONECRD*", "*ONECARD*"];
const SENDER_PATTERN = SENDER_PATTERNS.join("|");

export const ONECARD_BOOKING_TRANSACTION_RULE: SeedRule = {
  id: "onecard-booking-transaction-v1",
  label: "OneCard booking or transaction",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `You've\\s+made\\s+a\\s+(?:booking|transaction)\\s+of\\s+Rs\\.?\\s*(?<amount>${AMT})\\s+on\\s+(?<merchant>.+?)\\s+on\\s+card\\s+(?:ending\\s+)?(?<last4>[Xx*\\d]+)`,
  typeMode: "DEBIT",
};

export const ONECARD_FUEL_RULE: SeedRule = {
  id: "onecard-fuel-v1",
  label: "OneCard fuel spend",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `You've\\s+fueled\\s+up\\s+for\\s+Rs\\.?\\s*(?<amount>${AMT})\\s+at\\s+(?<merchant>.+?)\\s+on\\s+card\\s+(?:ending\\s+)?(?<last4>[Xx*\\d]+)`,
  typeMode: "DEBIT",
};

export const ONECARD_SPENT_RULE: SeedRule = {
  id: "onecard-spent-v1",
  label: "OneCard spend",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `You've\\s+spent\\s+Rs\\.?\\s*(?<amount>${AMT})\\s+(?:at|on)\\s+(?<merchant>.+?)\\s+on\\s+card\\s+(?:ending\\s+)?(?<last4>[Xx*\\d]+)`,
  typeMode: "DEBIT",
};

export const ONECARD_BANK_RULES: SeedRule[] = [
  ONECARD_BOOKING_TRANSACTION_RULE,
  ONECARD_FUEL_RULE,
  ONECARD_SPENT_RULE,
];

/**
 * Retrofits the OneCard senders + parsing rules onto an existing install.
 * Idempotent via FLAG; the allowlist inserts also use OR IGNORE against
 * each pattern's own UNIQUE index as a second guard.
 */
export async function seedOneCardBank(db: SQLiteDatabase): Promise<void> {
  const done = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM app_kv WHERE key = ?",
    [FLAG]
  );
  if (done) return;

  for (const pattern of SENDER_PATTERNS) {
    await db.runAsync(
      "INSERT OR IGNORE INTO sender_allowlist (id, pattern, label, enabled) VALUES (?, ?, ?, 1)",
      [newId(), pattern, "OneCard"]
    );
  }

  let priority = 100;
  for (const r of ONECARD_BANK_RULES) {
    await db.runAsync(
      `INSERT INTO parsing_rules
         (id, label, sender_pattern, body_pattern, flags, type_mode, merchant_const,
          date_formats, priority, source, enabled, hit_count, created_at)
       VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?, 'SEED', 1, 0, ?)`,
      [
        r.id,
        r.label,
        r.senderPattern,
        r.bodyPattern,
        r.flags ?? "i",
        r.typeMode,
        JSON.stringify(r.dateFormats ?? []),
        priority++,
        Date.now(),
      ]
    );
  }

  await db.runAsync(
    "INSERT OR REPLACE INTO app_kv (key, value) VALUES (?, ?)",
    [FLAG, String(Date.now())]
  );
}

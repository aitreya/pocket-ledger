import type { SQLiteDatabase } from "expo-sqlite";
import { newId } from "@/lib/id";
import type { SeedRule } from "./seedParsingRules";

/**
 * One-shot flag (see seedYesBankRcs) so this also retrofits installs whose
 * sender_allowlist/parsing_rules tables are already non-empty — the seedV2 /
 * seedParsingRules "only when empty" guards would otherwise skip them forever.
 */
const FLAG = "seed:credBank:done";

const AMT = "[\\d,]+(?:\\.\\d+)?";

/**
 * CRED's `canHandle()` (ground-truth Kotlin) accepts senders:
 * - DLT patterns: JK-CREDIN-S, AX-CREDIN-S, AX-CRED-T, etc.
 * - Bare names: CRED, CREDIN
 */
const SENDER_PATTERNS = [
  "*-CREDIN-S",
  "*-CRED-S",
  "*-CRED-T",
  "*-CRED-P",
  "*-CRED-G",
  "CRED",
  "CREDIN",
];
const SENDER_PATTERN = SENDER_PATTERNS.join("|");

/**
 * CRED bill payment shape:
 * "Payment of Rs.10,000 has been successfully credited towards your ICICI Bank Credit Card. Your payment was settled in 3 seconds - CRED"
 */
export const CRED_PAYMENT_RULE: SeedRule = {
  id: "cred-payment-v1",
  label: "CRED payment",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Payment\\s+of\\s+Rs\\.?\\s*(?<amount>${AMT})\\s+has\\s+been\\s+.*?credited\\s+towards\\s+your\\s+(?<merchant>.+?\\s+Credit\\s+Card)`,
  typeMode: "CREDIT",
};

export const CRED_BANK_RULES: SeedRule[] = [
  CRED_PAYMENT_RULE,
];

/**
 * Retrofits the CRED sender + parsing rules onto an existing install.
 * Idempotent via FLAG; the allowlist inserts also use OR IGNORE against
 * each pattern's own UNIQUE index as a second guard.
 */
export async function seedCredBank(db: SQLiteDatabase): Promise<void> {
  const done = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM app_kv WHERE key = ?",
    [FLAG]
  );
  if (done) return;

  for (const pattern of SENDER_PATTERNS) {
    await db.runAsync(
      "INSERT OR IGNORE INTO sender_allowlist (id, pattern, label, enabled) VALUES (?, ?, ?, 1)",
      [newId(), pattern, "CRED"]
    );
  }

  let priority = 100;
  for (const r of CRED_BANK_RULES) {
    await db.runAsync(
      `INSERT INTO parsing_rules
         (id, label, sender_pattern, body_pattern, flags, type_mode, merchant_const,
          date_formats, priority, source, enabled, hit_count, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'SEED', 1, 0, ?)`,
      [
        r.id,
        r.label,
        r.senderPattern,
        r.bodyPattern,
        r.flags ?? "i",
        r.typeMode,
        r.merchantConst ?? null,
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

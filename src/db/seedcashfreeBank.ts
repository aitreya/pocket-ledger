import type { SQLiteDatabase } from "expo-sqlite";
import { newId } from "@/lib/id";
import type { SeedRule } from "./seedParsingRules";

/**
 * One-shot flag so this also retrofits installs whose
 * sender_allowlist/parsing_rules tables are already non-empty.
 */
const FLAG = "seed:cashfreeBank:done";

const AMT = "[\\d,]+(?:\\.\\d+)?";

const SENDER_PATTERN = "*CSHFRE*";

/**
 * Cashfree payment confirmation rule.
 * Example: "Payment INR 50.00 (ID:1234567890) confirmed for order #abc_123 on MerchantName. Powered by Cashfree"
 */
export const CASHFREE_CONFIRM_RULE: SeedRule = {
  id: "cashfree-confirm-v1",
  label: "Cashfree payment confirmation",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Payment\\s+INR\\s+(?<amount>${AMT})\\s+(?:\\(ID:\\s*(?<ref>[A-Za-z0-9]+)\\)\\s+)?confirmed\\s+for\\s+order\\s+#\\S+\\s+on\\s+(?<merchant>[^.\\n\\r]+?)(?:\\.|$)`,
  typeMode: "DEBIT",
};

export const CASHFREE_BANK_RULES: SeedRule[] = [
  CASHFREE_CONFIRM_RULE,
];

/**
 * Retrofits the Cashfree sender + parsing rules onto an existing install.
 * Idempotent via FLAG.
 */
export async function seedcashfreeBank(db: SQLiteDatabase): Promise<void> {
  const done = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM app_kv WHERE key = ?",
    [FLAG]
  );
  if (done) return;

  await db.runAsync(
    "INSERT OR IGNORE INTO sender_allowlist (id, pattern, label, enabled) VALUES (?, ?, ?, 1)",
    [newId(), SENDER_PATTERN, "Cashfree"]
  );

  let priority = 100;
  for (const r of CASHFREE_BANK_RULES) {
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

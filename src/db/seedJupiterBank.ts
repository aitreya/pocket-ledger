import type { SQLiteDatabase } from "expo-sqlite";
import { newId } from "@/lib/id";
import type { SeedRule } from "./seedParsingRules";

/**
 * One-shot flag so this also retrofits installs whose
 * sender_allowlist/parsing_rules tables are already non-empty.
 */
const FLAG = "seed:jupiterBank:done";

const AMT = "[\\d,]+(?:\\.\\d+)?";

const SENDER_PATTERN = "*JTEDGE*";

export const JUPITER_UPI_DEBIT_RULE: SeedRule = {
  id: "jupiter-upi-debit-v1",
  label: "Jupiter Bank UPI debit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Rs\\.?\\s*(?<amount>${AMT})\\s+debited from A\\/c (?:Card\\s+)?ending\\s+(?<last4>\\d{4})\\s+to\\s+(?<merchant>[^\\s@]+)(?:@\\S+)?\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2,4}(?:\\s+\\d{2}:\\d{2}:\\d{2})?)\\.?\\s*UPI Ref no\\.?\\s*(?<ref>[A-Za-z0-9]+)`,
  typeMode: "DEBIT",
  dateFormats: ["dd-MM-yyyy HH:mm:ss", "dd-MM-yyyy", "dd-MM-yy HH:mm:ss", "dd-MM-yy"],
};

export const JUPITER_UPI_CREDIT_RULE: SeedRule = {
  id: "jupiter-upi-credit-v1",
  label: "Jupiter Bank UPI credit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Rs\\.?\\s*(?<amount>${AMT})\\s+credited to A\\/c (?:Card\\s+)?ending\\s+(?<last4>\\d{4})\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2,4}(?:\\s+\\d{2}:\\d{2}:\\d{2})?)\\s+from\\s+(?<merchant>[^\\s@]+)(?:@\\S+)?\\.?\\s*UPI Ref no\\.?\\s*(?<ref>[A-Za-z0-9]+)`,
  typeMode: "CREDIT",
  dateFormats: ["dd-MM-yyyy HH:mm:ss", "dd-MM-yyyy", "dd-MM-yy HH:mm:ss", "dd-MM-yy"],
};

export const JUPITER_CARD_SPEND_RULE: SeedRule = {
  id: "jupiter-card-spend-v1",
  label: "Jupiter Bank card spend",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Rs\\.?\\s*(?<amount>${AMT})\\s+(?:debited|spent|charged) (?:to|on) your Edge CSB Bank RuPay Credit Card (?:Card\\s+)?ending\\s+(?<last4>\\d{4})\\s+at\\s+(?<merchant>.+?)\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2,4}(?:\\s+\\d{2}:\\d{2}:\\d{2})?)`,
  typeMode: "DEBIT",
  dateFormats: ["dd-MM-yyyy HH:mm:ss", "dd-MM-yyyy", "dd-MM-yy HH:mm:ss", "dd-MM-yy"],
};

export const JUPITER_BANK_RULES: SeedRule[] = [
  JUPITER_UPI_DEBIT_RULE,
  JUPITER_UPI_CREDIT_RULE,
  JUPITER_CARD_SPEND_RULE,
];

export async function seedJupiterBank(db: SQLiteDatabase): Promise<void> {
  const done = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM app_kv WHERE key = ?",
    [FLAG]
  );
  if (done) return;

  await db.runAsync(
    "INSERT OR IGNORE INTO sender_allowlist (id, pattern, label, enabled) VALUES (?, ?, ?, 1)",
    [newId(), SENDER_PATTERN, "Jupiter Bank"]
  );

  let priority = 100;
  for (const r of JUPITER_BANK_RULES) {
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

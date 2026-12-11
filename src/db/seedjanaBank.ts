import type { SQLiteDatabase } from "expo-sqlite";
import { newId } from "@/lib/id";
import type { SeedRule } from "./seedParsingRules";

/**
 * One-shot flag so this also retrofits installs whose
 * sender_allowlist/parsing_rules tables are already non-empty.
 */
const FLAG = "seed:janaBank:done";

const AMT = "[\\d,]+(?:\\.\\d+)?";

const SENDER_PATTERNS = ["*JANABK*", "*JANASFB*"];
const SENDER_PATTERN = SENDER_PATTERNS.join("|");

export const JANA_UPI_DEBIT_RULE: SeedRule = {
  id: "jana-upi-debit-v1",
  label: "Jana Small Finance Bank UPI debit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Your acct (?<last4>[Xx*\\d]+) is debited with (?:INR|Rs\\.?)\\s*(?<amount>${AMT})\\s+on\\s+(?<date>\\d{2}-[A-Za-z]{3}-\\d{2,4})\\s+to\\s+(?<merchant>[^@]+?)(?:@\\S+?)?(?:\\.\\s+|\\s+UPI\\b|$)(?:\\s*UPI Ref no\\s*(?<ref>\\d+))?`,
  typeMode: "DEBIT",
  dateFormats: ["dd-MMM-yy"],
};

export const JANA_UPI_CREDIT_RULE: SeedRule = {
  id: "jana-upi-credit-v1",
  label: "Jana Small Finance Bank UPI credit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Your acct (?<last4>[Xx*\\d]+) is credited with (?:INR|Rs\\.?)\\s*(?<amount>${AMT})\\s+on\\s+(?<date>\\d{2}-[A-Za-z]{3}-\\d{2,4})\\s+from\\s+(?<merchant>[^@]+?)(?:@\\S+?)?(?:\\.\\s+|\\s+UPI\\b|$)(?:\\s*UPI Ref no\\s*(?<ref>\\d+))?`,
  typeMode: "CREDIT",
  dateFormats: ["dd-MMM-yy"],
};

export const JANA_BANK_RULES: SeedRule[] = [
  JANA_UPI_DEBIT_RULE,
  JANA_UPI_CREDIT_RULE,
];

export async function seedjanaBank(db: SQLiteDatabase): Promise<void> {
  const done = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM app_kv WHERE key = ?",
    [FLAG]
  );
  if (done) return;

  for (const pattern of SENDER_PATTERNS) {
    await db.runAsync(
      "INSERT OR IGNORE INTO sender_allowlist (id, pattern, label, enabled) VALUES (?, ?, ?, 1)",
      [newId(), pattern, "Jana Small Finance Bank"]
    );
  }

  let priority = 100;
  for (const r of JANA_BANK_RULES) {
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

import type { SQLiteDatabase } from "expo-sqlite";
import { newId } from "@/lib/id";
import type { SeedRule } from "./seedParsingRules";

/**
 * One-shot flag so this also retrofits installs whose
 * sender_allowlist/parsing_rules tables are already non-empty.
 */
const FLAG = "seed:karnatakaBank:done";

const AMT = "[\\d,]+(?:\\.\\d+)?";

const SENDER_PATTERNS = [
  "*KARNATAKA BANK*",
  "*KARNATAKABANK*",
  "*KBLBNK*",
  "*KTKBANK*",
  "*KARBANK*",
];
const SENDER_PATTERN = SENDER_PATTERNS.join("|");

export const KARNATAKA_ACH_RULE: SeedRule = {
  id: "karnataka-ach-v1",
  label: "Karnataka Bank ACH transaction",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Your (?:Account|a\\/c)\\s+x?(?<last4>[xX\\d]+)x?\\s+(?:has been|is)\\s+(?:DEBITED|credited|debited)\\s+(?:for|by)\\s+Rs\\.?\\s*(?<amount>${AMT})\\/?\\-?(?:\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2,4}(?:\\s+\\d{2}:\\d{2}:\\d{2})?))?\\.?\\s*Info:\\s*ACH[A-Za-z]*-(?<merchant>[^/\\n]+)\\/`,
  typeMode: "AUTO",
  dateFormats: ["dd-MM-yyyy HH:mm:ss", "dd-MM-yyyy", "dd-MM-yy"],
};

export const KARNATAKA_LIC_INDIA_RULE: SeedRule = {
  id: "karnataka-lic-india-v1",
  label: "Karnataka Bank LIC of India debit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Your (?:Account|a\\/c)\\s+x?(?<last4>[xX\\d]+)x?\\s+has been DEBITED for Rs\\.?\\s*(?<amount>${AMT})\\/?\\-?(?:\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2,4}(?:\\s+\\d{2}:\\d{2}:\\d{2})?))?.*lic of india`,
  typeMode: "DEBIT",
  merchantConst: "LIC of India",
  dateFormats: ["dd-MM-yyyy HH:mm:ss", "dd-MM-yyyy", "dd-MM-yy"],
};

export const KARNATAKA_DEBIT_RULE: SeedRule = {
  id: "karnataka-debit-v1",
  label: "Karnataka Bank debit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Your (?:Account|a\\/c)\\s+x?(?<last4>[xX\\d]+)x?\\s+has been DEBITED for Rs\\.?\\s*(?<amount>${AMT})\\/?\\-?(?:\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2,4}(?:\\s+\\d{2}:\\d{2}:\\d{2})?))?\\s+to\\s+(?<merchant>[^.\\n]+)(?:\\.?\\s*UPI\\s+Ref\\s+no\\s+(?<ref>\\d+))?(?:\\.?\\s*Balance is Rs\\.?[0-9,]+(?:\\.\\d{2})?)?`,
  typeMode: "DEBIT",
  dateFormats: ["dd-MM-yyyy HH:mm:ss", "dd-MM-yyyy", "dd-MM-yy"],
};

export const KARNATAKA_CREDIT_RULE: SeedRule = {
  id: "karnataka-credit-v1",
  label: "Karnataka Bank credit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Your (?:a\\/c|Account)\\s+x?(?<last4>[xX\\d]+)x?\\s+is\\s+credited\\s+by\\s+Rs\\.?\\s*(?<amount>${AMT})(?:\\s+from\\s+(?<merchant>\\S+))?\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2,4}(?:\\s+\\d{2}:\\d{2}:\\d{2})?)(?:\\.?\\s*UPI\\s+Ref\\s+no\\s+(?<ref>\\d+))?(?:\\.?\\s*Balance is Rs\\.?[0-9,]+(?:\\.\\d{2})?)?`,
  typeMode: "CREDIT",
  dateFormats: ["dd-MM-yyyy HH:mm:ss", "dd-MM-yyyy", "dd-MM-yy"],
};

export const KARNATAKA_UPI_FALLBACK_RULE: SeedRule = {
  id: "karnataka-upi-fallback-v1",
  label: "Karnataka Bank UPI transaction fallback",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Your (?:Account|a\\/c)\\s+x?(?<last4>[xX\\d]+)x?\\s+(?:has been|is)\\s+(?:DEBITED|credited|debited)\\s+(?:for|by)\\s+Rs\\.?\\s*(?<amount>${AMT})\\/?\\-?\\s+via UPI(?:\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2,4}(?:\\s+\\d{2}:\\d{2}:\\d{2})?))?(?:\\.?\\s*UPI\\s+Ref\\s+no\\s+(?<ref>\\d+))?`,
  typeMode: "AUTO",
  merchantConst: "UPI Transaction",
  dateFormats: ["dd-MM-yyyy HH:mm:ss", "dd-MM-yyyy", "dd-MM-yy"],
};

export const KARNATAKA_GENERIC_DEBIT_RULE: SeedRule = {
  id: "karnataka-generic-debit-v1",
  label: "Karnataka Bank generic debit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Your (?:Account|a\\/c)\\s+x?(?<last4>[xX\\d]+)x?\\s+has been DEBITED for Rs\\.?\\s*(?<amount>${AMT})\\/?\\-?(?:\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2,4}(?:\\s+\\d{2}:\\d{2}:\\d{2})?))?`,
  typeMode: "DEBIT",
  dateFormats: ["dd-MM-yyyy HH:mm:ss", "dd-MM-yyyy", "dd-MM-yy"],
};

export const KARNATAKA_GENERIC_CREDIT_RULE: SeedRule = {
  id: "karnataka-generic-credit-v1",
  label: "Karnataka Bank generic credit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Your (?:a\\/c|Account)\\s+x?(?<last4>[xX\\d]+)x?\\s+is\\s+credited\\s+by\\s+Rs\\.?\\s*(?<amount>${AMT})(?:\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2,4}(?:\\s+\\d{2}:\\d{2}:\\d{2})?))?`,
  typeMode: "CREDIT",
  dateFormats: ["dd-MM-yyyy HH:mm:ss", "dd-MM-yyyy", "dd-MM-yy"],
};

export const KARNATAKA_BANK_RULES: SeedRule[] = [
  KARNATAKA_ACH_RULE,
  KARNATAKA_LIC_INDIA_RULE,
  KARNATAKA_DEBIT_RULE,
  KARNATAKA_CREDIT_RULE,
  KARNATAKA_UPI_FALLBACK_RULE,
  KARNATAKA_GENERIC_DEBIT_RULE,
  KARNATAKA_GENERIC_CREDIT_RULE,
];

export async function seedkarnatakaBank(db: SQLiteDatabase): Promise<void> {
  const done = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM app_kv WHERE key = ?",
    [FLAG]
  );
  if (done) return;

  for (const pattern of SENDER_PATTERNS) {
    await db.runAsync(
      "INSERT OR IGNORE INTO sender_allowlist (id, pattern, label, enabled) VALUES (?, ?, ?, 1)",
      [newId(), pattern, "Karnataka Bank"]
    );
  }

  let priority = 100 + KARNATAKA_BANK_RULES.length;
  for (const r of KARNATAKA_BANK_RULES) {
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
        priority--,
        Date.now(),
      ]
    );
  }

  await db.runAsync(
    "INSERT OR REPLACE INTO app_kv (key, value) VALUES (?, ?)",
    [FLAG, String(Date.now())]
  );
}

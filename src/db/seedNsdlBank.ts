import type { SQLiteDatabase } from "expo-sqlite";
import { newId } from "@/lib/id";
import type { SeedRule } from "./seedParsingRules";

/**
 * One-shot flag (see seedYesBankRcs) so this also retrofits installs whose
 * sender_allowlist/parsing_rules tables are already non-empty — the seedV2 /
 * seedParsingRules "only when empty" guards would otherwise skip them forever.
 */
const FLAG = "seed:nsdlBank:done";

const AMT = "[\\d,]+(?:\\.\\d+)?";

/**
 * NSDL Payments Bank's Kotlin `canHandle()` accepts any sender that contains "NSDLPB" (case-insensitive).
 */
const SENDER_PATTERN = "*NSDLPB*";

/**
 * NSDL Payments Bank's Kotlin parser extracts amount / merchant / last4 / date via
 * separate small regexes tried in sequence (extractAmount / extractMerchant /
 * extractAccountLast4), not one combined pattern. Each rule below merges that
 * per-field logic for one real message shape into a single named-group regex.
 */

/**
 * UPI Debit V1 (starting with Rs):
 * "Rs. 100.00 debited from A/c XX1234 for linked myupihandle@oksbi. UPI Ref 122345526539"
 */
export const NSDL_UPI_DEBIT_V1_RULE: SeedRule = {
  id: "nsdl-upi-debit-v1",
  label: "NSDL Payments Bank UPI debit v1",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Rs\\.?\\s*(?<amount>${AMT})\\s+debited\\s+(?:from|for)\\s+A\\/c(?:\\s+no)?\\s+(?<last4>[Xx*\\d]+)\\s+for\\s+linked\\s+(?<merchant>[A-Za-z0-9.\\-_]+?)(?:@\\S+?)?\\.?\\s+UPI\\s+Ref(?:\\s+No)?\\s+(?<ref>\\d+)(?:\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2,4}\\s+\\d{2}:\\d{2}:\\d{2}))?`,
  typeMode: "DEBIT",
  dateFormats: ["dd-MM-yyyy HH:mm:ss", "dd-MM-yy HH:mm:ss"],
};

/**
 * UPI Debit V2 (starting with A/c / customer info):
 * "Your A/c XX1234 has been debited for Rs 100.00 for linked myupihandle@oksbi. UPI Ref 122345526539"
 */
export const NSDL_UPI_DEBIT_V2_RULE: SeedRule = {
  id: "nsdl-upi-debit-v2",
  label: "NSDL Payments Bank UPI debit v2",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `(?:Your\\s+)?A\\/c(?:\\s+no)?\\s+(?<last4>[Xx*\\d]+)\\s+has\\s+been\\s+debited\\s+for\\s+Rs\\.?\\s*(?<amount>${AMT})\\s+for\\s+linked\\s+(?<merchant>[A-Za-z0-9.\\-_]+?)(?:@\\S+?)?\\.?\\s+UPI\\s+Ref(?:\\s+No)?\\s+(?<ref>\\d+)(?:\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2,4}\\s+\\d{2}:\\d{2}:\\d{2}))?`,
  typeMode: "DEBIT",
  dateFormats: ["dd-MM-yyyy HH:mm:ss", "dd-MM-yy HH:mm:ss"],
};

/**
 * UPI Credit V1 (starting with Rs):
 * "Rs.500.00 credited to A/c no XX1234. UPI Ref No 512345678914"
 */
export const NSDL_UPI_CREDIT_V1_RULE: SeedRule = {
  id: "nsdl-upi-credit-v1",
  label: "NSDL Payments Bank UPI credit v1",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Rs\\.?\\s*(?<amount>${AMT})\\s+credited\\s+to\\s+(?:your\\s+)?A\\/c(?:\\s+no)?\\s+(?<last4>[Xx*\\d]+)(?:\\s+via\\s+UPI)?\\.?\\s*\\(?UPI\\s+Ref(?:\\s+No)?\\s+(?<ref>\\d+)\\)?(?:\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2,4}\\s+\\d{2}:\\d{2}:\\d{2}))?`,
  typeMode: "CREDIT",
  dateFormats: ["dd-MM-yyyy HH:mm:ss", "dd-MM-yy HH:mm:ss"],
};

/**
 * UPI Credit V2 (starting with A/c / customer info):
 * "Your A/c no XX1234 has been credited with Rs 500.00 (UPI Ref No 512345678914)"
 */
export const NSDL_UPI_CREDIT_V2_RULE: SeedRule = {
  id: "nsdl-upi-credit-v2",
  label: "NSDL Payments Bank UPI credit v2",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `(?:Your\\s+)?A\\/c(?:\\s+no)?\\s+(?<last4>[Xx*\\d]+)\\s+has\\s+been\\s+credited\\s+(?:with|by)\\s+Rs\\.?\\s*(?<amount>${AMT})(?:\\s+via\\s+UPI)?\\.?\\s*\\(?UPI\\s+Ref(?:\\s+No)?\\s+(?<ref>\\d+)\\)?(?:\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2,4}\\s+\\d{2}:\\d{2}:\\d{2}))?`,
  typeMode: "CREDIT",
  dateFormats: ["dd-MM-yyyy HH:mm:ss", "dd-MM-yy HH:mm:ss"],
};

export const NSDL_BANK_RULES: SeedRule[] = [
  NSDL_UPI_DEBIT_V1_RULE,
  NSDL_UPI_DEBIT_V2_RULE,
  NSDL_UPI_CREDIT_V1_RULE,
  NSDL_UPI_CREDIT_V2_RULE,
];

export async function seedNsdlBank(db: SQLiteDatabase): Promise<void> {
  const done = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM app_kv WHERE key = ?",
    [FLAG]
  );
  if (done) return;

  await db.runAsync(
    "INSERT OR IGNORE INTO sender_allowlist (id, pattern, label, enabled) VALUES (?, ?, ?, 1)",
    [newId(), SENDER_PATTERN, "NSDL Payments Bank"]
  );

  let priority = 100;
  for (const r of NSDL_BANK_RULES) {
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

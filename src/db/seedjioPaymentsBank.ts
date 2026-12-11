import type { SQLiteDatabase } from "expo-sqlite";
import { newId } from "@/lib/id";
import type { SeedRule } from "./seedParsingRules";

/**
 * One-shot flag so this also retrofits installs whose
 * sender_allowlist/parsing_rules tables are already non-empty.
 */
const FLAG = "seed:jioPaymentsBank:done";

const AMT = "[\\d,]+(?:\\.\\d+)?";

const SENDER_PATTERN = "*JIOPBS*";

const DATE_FORMATS = [
  "dd-MM-yy HH:mm:ss",
  "dd-MM-yyyy HH:mm:ss",
  "d-M-yy HH:mm:ss",
  "d-M-yyyy HH:mm:ss",
  "dd-MM-yy hh:mm:ss a",
  "dd-MM-yyyy hh:mm:ss a",
  "dd-MM-yy",
  "dd-MM-yyyy",
];

/**
 * UPI Debit rule:
 * E.g. "JPB A/c x1234 debited with Rs. 500.00 on 07-07-26 via UPI/DR/520300007125/Merchant Name."
 */
export const JIO_PAYMENTS_UPI_DEBIT_RULE: SeedRule = {
  id: "jioPayments-upi-debit-v1",
  label: "Jio Payments Bank UPI debit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `JPB\\s+A\\/c\\s+(?<last4>[x\\d]+)\\s+(?:is\\s+)?debited\\s+with\\s+Rs\\.?\\s*(?<amount>${AMT})(?:\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2,4}(?:\\s+\\d{2}:\\d{2}:\\d{2})?))?\\s+(?:for|by|via)\\s+UPI\\/DR\\/(?<ref>\\d+)\\/(?<merchant>[^.\\n]+?)(?:\\s*\\.|\\s*$)`,
  typeMode: "DEBIT",
  dateFormats: DATE_FORMATS,
};

/**
 * UPI Credit rule:
 * E.g. "JPB A/c x1234 credited with Rs.1670.00 on 07-07-26 via UPI/CR/700003371002/Merchant Name."
 */
export const JIO_PAYMENTS_UPI_CREDIT_RULE: SeedRule = {
  id: "jioPayments-upi-credit-v1",
  label: "Jio Payments Bank UPI credit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `JPB\\s+A\\/c\\s+(?<last4>[x\\d]+)\\s+(?:is\\s+)?credited\\s+with\\s+Rs\\.?\\s*(?<amount>${AMT})(?:\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2,4}(?:\\s+\\d{2}:\\d{2}:\\d{2})?))?\\s+(?:by|via)\\s+UPI\\/CR\\/(?<ref>\\d+)\\/(?<merchant>[^.\\n]+?)(?:\\s*\\.|\\s*$)`,
  typeMode: "CREDIT",
  dateFormats: DATE_FORMATS,
};

/**
 * Sent from with explicit recipient/merchant rule:
 * E.g. "Rs. 1170.00 Sent from JPB A/c x1234 to Merchant Name on 07-07-26."
 */
export const JIO_PAYMENTS_SENT_FROM_WITH_MERCHANT_RULE: SeedRule = {
  id: "jioPayments-sent-from-with-merchant-v1",
  label: "Jio Payments Bank sent from with merchant",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Rs\\.?\\s*(?<amount>${AMT})\\s+Sent\\s+from\\s+JPB\\s+A\\/c\\s+(?<last4>[x\\d]+)\\s+to\\s+(?<merchant>[^.]+?)(?:\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2,4}(?:\\s+\\d{2}:\\d{2}:\\d{2})?))?(?:\\s*\\.|\\s*$)`,
  typeMode: "DEBIT",
  dateFormats: DATE_FORMATS,
};

/**
 * Sent from fallback rule:
 * E.g. "Rs. 1170.00 Sent from JPB A/c x1234 on 07-07-26."
 */
export const JIO_PAYMENTS_SENT_FROM_FALLBACK_RULE: SeedRule = {
  id: "jioPayments-sent-from-fallback-v1",
  label: "Jio Payments Bank sent from fallback",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Rs\\.?\\s*(?<amount>${AMT})\\s+Sent\\s+from\\s+JPB\\s+A\\/c\\s+(?<last4>[x\\d]+)(?:\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2,4}(?:\\s+\\d{2}:\\d{2}:\\d{2})?))?(?:\\s*\\.|\\s*$)`,
  typeMode: "DEBIT",
  merchantConst: "Money Transfer",
  dateFormats: DATE_FORMATS,
};

export const JIO_PAYMENTS_BANK_RULES: SeedRule[] = [
  JIO_PAYMENTS_SENT_FROM_FALLBACK_RULE,
  JIO_PAYMENTS_SENT_FROM_WITH_MERCHANT_RULE,
  JIO_PAYMENTS_UPI_CREDIT_RULE,
  JIO_PAYMENTS_UPI_DEBIT_RULE,
];

export async function seedjioPaymentsBank(db: SQLiteDatabase): Promise<void> {
  const done = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM app_kv WHERE key = ?",
    [FLAG]
  );
  if (done) return;

  await db.runAsync(
    "INSERT OR IGNORE INTO sender_allowlist (id, pattern, label, enabled) VALUES (?, ?, ?, 1)",
    [newId(), SENDER_PATTERN, "Jio Payments Bank"]
  );

  let priority = 100;
  for (const r of JIO_PAYMENTS_BANK_RULES) {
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

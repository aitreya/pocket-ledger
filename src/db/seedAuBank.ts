import type { SQLiteDatabase } from "expo-sqlite";
import { newId } from "@/lib/id";
import type { SeedRule } from "./seedParsingRules";

/**
 * One-shot flag so this also retrofits installs whose
 * sender_allowlist/parsing_rules tables are already non-empty.
 */
const FLAG = "seed:auBank:done";

const AMT = "[\\d,]+(?:\\.\\d+)?";

/**
 * AU Small Finance Bank's Kotlin `canHandle()` accepts any sender that contains "AUBANK".
 */
const SENDER_PATTERNS = ["*AUBANK*"];
const SENDER_PATTERN = SENDER_PATTERNS.join("|");

/**
 * UPI Debit Format 1: UPI/DR/ref/merchant/ifsc/acct or short form ending at merchant
 */
export const AU_UPI_DEBIT_V1_RULE: SeedRule = {
  id: "au-upi-debit-v1",
  label: "AU Bank UPI debit (format 1)",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Debited\\s+INR\\s+(?<amount>${AMT})\\s+from\\s+A\\/c\\s+(?<last4>[Xx*\\d]+)\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{4})\\.?\\s+Ref\\s+UPI\\/(?:DR|CR)\\/(?<ref>\\d+)\\/(?<merchant>[^/\\n(.]+)(?:\\/[A-Z]\\w*\\/\\d+|\\([^)]+\\))?(?:\\s*\\.|$|\\b)`,
  typeMode: "DEBIT",
  dateFormats: ["dd-MM-yyyy", "dd-MM-yy"],
};

/**
 * UPI Debit Format 2: UPI/ref/UPI/merchant(account)
 */
export const AU_UPI_DEBIT_V2_RULE: SeedRule = {
  id: "au-upi-debit-v2",
  label: "AU Bank UPI debit (format 2)",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Debited\\s+INR\\s+(?<amount>${AMT})\\s+from\\s+A\\/c\\s+(?<last4>[Xx*\\d]+)\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{4})\\.?\\s+Ref\\s+UPI\\/(?<ref>\\d+)\\/\\w+\\/(?<merchant>[^/\\n(.]+)(?:\\([^)]+\\))?(?:\\s*\\.|$|\\b)`,
  typeMode: "DEBIT",
  dateFormats: ["dd-MM-yyyy", "dd-MM-yy"],
};

/**
 * UPI Credit Format 1: UPI/DR/ref/merchant/ifsc/acct or short form ending at merchant
 */
export const AU_UPI_CREDIT_V1_RULE: SeedRule = {
  id: "au-upi-credit-v1",
  label: "AU Bank UPI credit (format 1)",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Credited\\s+INR\\s+(?<amount>${AMT})\\s+to\\s+A\\/c\\s+(?<last4>[Xx*\\d]+)\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{4})\\.?\\s+Ref\\s+UPI\\/(?:DR|CR)\\/(?<ref>\\d+)\\/(?<merchant>[^/\\n(.]+)(?:\\/[A-Z]\\w*\\/\\d+|\\([^)]+\\))?(?:\\s*\\.|$|\\b)`,
  typeMode: "CREDIT",
  dateFormats: ["dd-MM-yyyy", "dd-MM-yy"],
};

/**
 * UPI Credit Format 2: UPI/ref/UPI/merchant(account)
 */
export const AU_UPI_CREDIT_V2_RULE: SeedRule = {
  id: "au-upi-credit-v2",
  label: "AU Bank UPI credit (format 2)",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Credited\\s+INR\\s+(?<amount>${AMT})\\s+to\\s+A\\/c\\s+(?<last4>[Xx*\\d]+)\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{4})\\.?\\s+Ref\\s+UPI\\/(?<ref>\\d+)\\/\\w+\\/(?<merchant>[^/\\n(.]+)(?:\\([^)]+\\))?(?:\\s*\\.|$|\\b)`,
  typeMode: "CREDIT",
  dateFormats: ["dd-MM-yyyy", "dd-MM-yy"],
};

/**
 * Short-form UPI Debit (e.g. Dr INR XXX)
 */
export const AU_DR_INR_UPI_RULE: SeedRule = {
  id: "au-dr-inr-upi-v1",
  label: "AU Bank Dr INR UPI",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Dr\\.?\\s+INR\\s+(?<amount>${AMT})\\s+from\\s+A\\/c\\s+(?<last4>[Xx*\\d]+)\\.?(?:\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{4}))?\\.?(?:\\s+Ref\\s+UPI\\/(?:DR|CR)?\\/?(?<ref>\\d+)\\/(?<merchant>[^/\\n(.]+)(?:\\/[A-Z]\\w*\\/\\d+|\\([^)]+\\))?)?`,
  typeMode: "DEBIT",
  dateFormats: ["dd-MM-yyyy", "dd-MM-yy"],
};

/**
 * Short-form UPI Credit (e.g. Cr INR XXX)
 */
export const AU_CR_INR_UPI_RULE: SeedRule = {
  id: "au-cr-inr-upi-v1",
  label: "AU Bank Cr INR UPI",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Cr\\.?\\s+INR\\s+(?<amount>${AMT})\\s+to\\s+A\\/c\\s+(?<last4>[Xx*\\d]+)\\.?(?:\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{4}))?\\.?(?:\\s+Ref\\s+UPI\\/(?:DR|CR)?\\/?(?<ref>\\d+)\\/(?<merchant>[^/\\n(.]+)(?:\\/[A-Z]\\w*\\/\\d+|\\([^)]+\\))?)?`,
  typeMode: "CREDIT",
  dateFormats: ["dd-MM-yyyy", "dd-MM-yy"],
};

/**
 * Card Spend: INR XXX spent at Merchant on Date
 */
export const AU_CARD_SPEND_RULE: SeedRule = {
  id: "au-card-spend-v1",
  label: "AU Bank card spend",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `INR\\s+(?<amount>${AMT})\\s+spent\\s+at\\s+(?<merchant>.+?)\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{4})(?:\\s+on\\s+AU\\s+Bank)?(?:\\s+(?:Card|A\\/c)\\s+(?<last4>[Xx*\\d]+))?`,
  typeMode: "DEBIT",
  dateFormats: ["dd-MM-yyyy", "dd-MM-yy"],
};

/**
 * ATM Withdrawal: withdrawn INR XXX / INR XXX withdrawn
 */
export const AU_ATM_WITHDRAWAL_RULE: SeedRule = {
  id: "au-atm-withdrawal-v1",
  label: "AU Bank ATM withdrawal",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `(?:withdrawn\\s+INR\\s+(?<amount>${AMT})|INR\\s+(?<amount>${AMT})\\s+withdrawn)(?:\\s+from\\s+A\\/c\\s+(?<last4>[Xx*\\d]+))?(?:\\s+through\\s+ATM)?(?:\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{4}))?`,
  typeMode: "DEBIT",
  merchantConst: "ATM Withdrawal",
  dateFormats: ["dd-MM-yyyy", "dd-MM-yy"],
};

export const AU_BANK_RULES: SeedRule[] = [
  AU_UPI_DEBIT_V1_RULE,
  AU_UPI_DEBIT_V2_RULE,
  AU_UPI_CREDIT_V1_RULE,
  AU_UPI_CREDIT_V2_RULE,
  AU_DR_INR_UPI_RULE,
  AU_CR_INR_UPI_RULE,
  AU_CARD_SPEND_RULE,
  AU_ATM_WITHDRAWAL_RULE,
];

export async function seedAuBank(db: SQLiteDatabase): Promise<void> {
  const done = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM app_kv WHERE key = ?",
    [FLAG]
  );
  if (done) return;

  for (const pattern of SENDER_PATTERNS) {
    await db.runAsync(
      "INSERT OR IGNORE INTO sender_allowlist (id, pattern, label, enabled) VALUES (?, ?, ?, 1)",
      [newId(), pattern, "AU Small Finance Bank"]
    );
  }

  let priority = 100;
  for (const r of AU_BANK_RULES) {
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

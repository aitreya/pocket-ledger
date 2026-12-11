import type { SQLiteDatabase } from "expo-sqlite";
import { newId } from "@/lib/id";
import type { SeedRule } from "./seedParsingRules";

/**
 * One-shot flag so this also retrofits installs whose
 * sender_allowlist/parsing_rules tables are already non-empty.
 */
const FLAG = "seed:utkarshBank:done";

const AMT = "[\\d,]+(?:\\.\\d+)?";

/**
 * Utkarsh Small Finance Bank's Kotlin `canHandle()` accepts sender that contains
 * UTKSPR, UTKARSH, or UTKSFB.
 */
const SENDER_PATTERNS = ["*UTKSPR*", "*UTKARSH*", "*UTKSFB*"];
const SENDER_PATTERN = SENDER_PATTERNS.join("|");

/**
 * SuperCard UPI Spend: "Spent Rs.500.00 on SuperCard XX1234 for UPI-merchantname on 07-07-2026"
 */
export const UTKARSH_SUPERCARD_UPI_SPEND_RULE: SeedRule = {
  id: "utkarsh-supercard-upi-spend-v1",
  label: "Utkarsh Bank SuperCard UPI spend",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Spent\\s+(?:Rs\\.?|INR|₹)\\s*(?<amount>${AMT})\\s+on\\s+(?:your\\s+)?SuperCard\\s+(?<last4>[Xx*\\d]+)\\s+for\\s+UPI\\s*[-–]\\s*(?<merchant>[^\\s.]+?)\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2,4}|\\d{2}\\/\\d{2}\\/\\d{2,4})`,
  typeMode: "DEBIT",
  dateFormats: ["dd-MM-yy", "dd-MM-yyyy", "dd/MM/yy", "dd/MM/yyyy"],
};

/**
 * SuperCard Spend (Standard): "Spent Rs.500 on your SuperCard XX1234 at AMAZON on 07-07-2026"
 */
export const UTKARSH_SUPERCARD_SPEND_RULE: SeedRule = {
  id: "utkarsh-supercard-spend-v1",
  label: "Utkarsh Bank SuperCard spend",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Spent\\s+(?:Rs\\.?|INR|₹)\\s*(?<amount>${AMT})\\s+on\\s+(?:your\\s+)?SuperCard\\s+(?<last4>[Xx*\\d]+)\\s+(?:for|at)\\s+(?<merchant>[^0-9][^\\s]+?)\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2,4}|\\d{2}\\/\\d{2}\\/\\d{2,4})`,
  typeMode: "DEBIT",
  dateFormats: ["dd-MM-yy", "dd-MM-yyyy", "dd/MM/yy", "dd/MM/yyyy"],
};

/**
 * SuperCard UPI Payment (Fallback name): "UPI payment of Rs.500.00 on SuperCard XX1234 on 07-07-2026"
 * Matches when both "supercard" and "upi" are in the message, returns constant "UPI Payment"
 */
export const UTKARSH_SUPERCARD_UPI_PAYMENT_RULE: SeedRule = {
  id: "utkarsh-supercard-upi-payment-v1",
  label: "Utkarsh Bank SuperCard UPI payment",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `UPI\\s+payment\\s+of\\s+(?:Rs\\.?|INR|₹)\\s*(?<amount>${AMT})\\s+on\\s+(?:your\\s+)?SuperCard\\s+(?<last4>[Xx*\\d]+)\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2,4}|\\d{2}\\/\\d{2}\\/\\d{2,4})`,
  typeMode: "DEBIT",
  merchantConst: "UPI Payment",
  dateFormats: ["dd-MM-yy", "dd-MM-yyyy", "dd/MM/yy", "dd/MM/yyyy"],
};

/**
 * Account Debit: "Rs.500.00 debited from A/c XX1234 to merchantname on 07-07-2026"
 */
export const UTKARSH_ACCOUNT_DEBIT_RULE: SeedRule = {
  id: "utkarsh-account-debit-v1",
  label: "Utkarsh Bank account debit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `(?:Rs\\.?|INR|₹)\\s*(?<amount>${AMT})\\s+debited\\s+from\\s+(?:A\\/c|account)\\s+(?<last4>[Xx*\\d]+)\\s+(?:to\\s+(?<merchant>.+?)\\s+)?on\\s+(?<date>\\d{2}-\\d{2}-\\d{2,4}|\\d{2}\\/\\d{2}\\/\\d{2,4})(?:\\s+Ref\\s*(?<ref>\\d+))?`,
  typeMode: "DEBIT",
  dateFormats: ["dd-MM-yy", "dd-MM-yyyy", "dd/MM/yy", "dd/MM/yyyy"],
};

/**
 * Account Credit: "Rs.500.00 credited to A/c XX1234 on 07-07-2026 from merchantname"
 */
export const UTKARSH_ACCOUNT_CREDIT_RULE: SeedRule = {
  id: "utkarsh-account-credit-v1",
  label: "Utkarsh Bank account credit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `(?:Rs\\.?|INR|₹)\\s*(?<amount>${AMT})\\s+credited\\s+to\\s+(?:A\\/c|account)\\s+(?<last4>[Xx*\\d]+)\\s+(?:from\\s+(?<merchant>.+?)\\s+)?on\\s+(?<date>\\d{2}-\\d{2}-\\d{2,4}|\\d{2}\\/\\d{2}\\/\\d{2,4})(?:\\s+Ref\\s*(?<ref>\\d+))?`,
  typeMode: "CREDIT",
  dateFormats: ["dd-MM-yy", "dd-MM-yyyy", "dd/MM/yy", "dd/MM/yyyy"],
};

export const UTKARSH_BANK_RULES: SeedRule[] = [
  UTKARSH_SUPERCARD_UPI_SPEND_RULE,
  UTKARSH_SUPERCARD_SPEND_RULE,
  UTKARSH_SUPERCARD_UPI_PAYMENT_RULE,
  UTKARSH_ACCOUNT_DEBIT_RULE,
  UTKARSH_ACCOUNT_CREDIT_RULE,
];

export async function seedUtkarshBank(db: SQLiteDatabase): Promise<void> {
  const done = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM app_kv WHERE key = ?",
    [FLAG]
  );
  if (done) return;

  for (const pattern of SENDER_PATTERNS) {
    await db.runAsync(
      "INSERT OR IGNORE INTO sender_allowlist (id, pattern, label, enabled) VALUES (?, ?, ?, 1)",
      [newId(), pattern, "Utkarsh Small Finance Bank"]
    );
  }

  let priority = 100;
  for (const r of UTKARSH_BANK_RULES) {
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

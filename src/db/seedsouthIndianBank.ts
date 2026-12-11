import type { SQLiteDatabase } from "expo-sqlite";
import { newId } from "@/lib/id";
import type { SeedRule } from "./seedParsingRules";

/**
 * One-shot flag so this also retrofits installs whose
 * sender_allowlist/parsing_rules tables are already non-empty.
 */
const FLAG = "seed:southIndianBank:done";

const AMT = "[\\d,]+(?:\\.\\d+)?";

/**
 * South Indian Bank's DLT headers like AD-SIBSMS, CP-SIBSMS, VM-SIB, SIBBANK etc.
 * The common tokens contain SIBSMS, SIBBANK, or SOUTHINDIANBANK.
 */
const SENDER_PATTERNS = ["*SIBSMS*", "*SIBBANK*", "*SOUTHINDIANBANK*"];
const SENDER_PATTERN = SENDER_PATTERNS.join("|");

/**
 * UPI debit (detailed Info format):
 * "Dear Customer, Rs.500.00 has been debited from your A/c XX1234 on 20-08-25 12:13:23 by UPI transaction. Info: UPI/paytm/523273398527/SWIGGY on 20-08-25 12:13:23. Bal:Rs.10000.00"
 */
export const SOUTHINDIAN_UPI_DEBIT_RULE: SeedRule = {
  id: "southindian-upi-debit-v1",
  label: "South Indian Bank UPI debit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `(?:Rs\\.?|INR)\\s*(?<amount>${AMT}).*?\\bdebited\\b.*?(?:A\\/c|account|A\\/C)\\s+[Xx*]*(?<last4>\\d{4})\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2}\\s+\\d{2}:\\d{2}:\\d{2}).*?Info:\\s*UPI\\/[^/]+\\/(?<ref>\\d{12})\\/\\s*(?<merchant>[^/]+?)\\s+on`,
  typeMode: "DEBIT",
  dateFormats: ["yy-MM-dd HH:mm:ss"],
};

/**
 * UPI credit (detailed Info format):
 * "Dear Customer, Rs.500.00 has been credited to your A/c XX1234 on 20-08-25 12:13:23 by UPI transfer. Info: UPI/paytm/523273398527/JOHN DOE on 20-08-25 12:13:23. Bal:Rs.12000.00"
 */
export const SOUTHINDIAN_UPI_CREDIT_RULE: SeedRule = {
  id: "southindian-upi-credit-v1",
  label: "South Indian Bank UPI credit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `(?:Rs\\.?|INR)\\s*(?<amount>${AMT}).*?\\bcredited\\b.*?(?:A\\/c|account|A\\/C)\\s+[Xx*]*(?<last4>\\d{4})\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2}\\s+\\d{2}:\\d{2}:\\d{2}).*?Info:\\s*UPI\\/[^/]+\\/(?<ref>\\d{12})\\/\\s*(?<merchant>[^/]+?)\\s+on`,
  typeMode: "CREDIT",
  dateFormats: ["yy-MM-dd HH:mm:ss"],
};

/**
 * UPI debit (simple format with VPA):
 * "Rs.500.00 debited from A/c XX1234 on 20-08-25 12:13:23 via UPI to merchant@upi. Ref:523273398527. Bal:Rs.10000.00"
 */
export const SOUTHINDIAN_UPI_DEBIT_SIMPLE_RULE: SeedRule = {
  id: "southindian-upi-debit-simple-v1",
  label: "South Indian Bank UPI debit (simple)",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `(?:Rs\\.?|INR)\\s*(?<amount>${AMT})\\s+debited.*?(?:A\\/c|account|A\\/C)\\s+[Xx*]*(?<last4>\\d{4})\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2}\\s+\\d{2}:\\d{2}:\\d{2}).*?to\\s+(?<merchant>[^,\\s]+@[^\\s,]+)(?:.*?Ref(?:erence)?[:\\s]*(?<ref>\\d+))?`,
  typeMode: "DEBIT",
  dateFormats: ["yy-MM-dd HH:mm:ss"],
};

/**
 * UPI credit (simple format with VPA):
 * "Rs.500.00 credited to A/c XX1234 on 20-08-25 12:13:23 via UPI from sender@upi. Ref:523273398527. Bal:Rs.12000.00"
 */
export const SOUTHINDIAN_UPI_CREDIT_SIMPLE_RULE: SeedRule = {
  id: "southindian-upi-credit-simple-v1",
  label: "South Indian Bank UPI credit (simple)",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `(?:Rs\\.?|INR)\\s*(?<amount>${AMT})\\s+credited.*?(?:A\\/c|account|A\\/C)\\s+[Xx*]*(?<last4>\\d{4})\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2}\\s+\\d{2}:\\d{2}:\\d{2}).*?from\\s+(?<merchant>[^,\\s]+@[^\\s,]+)(?:.*?Ref(?:erence)?[:\\s]*(?<ref>\\d+))?`,
  typeMode: "CREDIT",
  dateFormats: ["yy-MM-dd HH:mm:ss"],
};

/**
 * Card spend:
 * "Rs.500.00 spent on card XX1234 at AMAZON on 20-08-25 12:13:23. Bal:Rs.1000.00"
 */
export const SOUTHINDIAN_CARD_SPEND_RULE: SeedRule = {
  id: "southindian-card-spend-v1",
  label: "South Indian Bank card spend",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `(?:Rs\\.?|INR)\\s*(?<amount>${AMT})\\s+spent\\s+on\\s+card\\s+[Xx*]*(?<last4>\\d{4})\\s+at\\s+(?<merchant>[^,\\n]+?)\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2}\\s+\\d{2}:\\d{2}:\\d{2})`,
  typeMode: "DEBIT",
  dateFormats: ["yy-MM-dd HH:mm:ss"],
};

/**
 * ATM withdrawal:
 * "Rs.5000.00 withdrawn from A/c XX1234 through ATM on 20-08-25 12:13:23. Bal:Rs.1000.00"
 */
export const SOUTHINDIAN_ATM_WITHDRAWAL_RULE: SeedRule = {
  id: "southindian-atm-withdrawal-v1",
  label: "South Indian Bank ATM withdrawal",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `(?:Rs\\.?|INR)\\s*(?<amount>${AMT})\\s+withdrawn\\s+from\\s+(?:A\\/c|account|A\\/C)\\s+[Xx*]*(?<last4>\\d{4})\\s+through\\s+ATM\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2}\\s+\\d{2}:\\d{2}:\\d{2})`,
  typeMode: "DEBIT",
  merchantConst: "ATM",
  dateFormats: ["yy-MM-dd HH:mm:ss"],
};

/**
 * Generic debit (from non-UPI, non-card format):
 * "DEBIT:Rs.983.75 AMAZON SHOPPING Bal:Rs.79184.67 A/c XX1234 on 20-08-25 12:13:23"
 */
export const SOUTHINDIAN_DEBIT_RULE: SeedRule = {
  id: "southindian-debit-v1",
  label: "South Indian Bank debit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `DEBIT[:\\s]*(?:Rs\\.?|INR)\\s*(?<amount>${AMT})\\s+(?<merchant>[A-Za-z0-9\\s&._-]+?)\\s+(?:Bal|Available).*?(?:A\\/c|account|A\\/C)\\s+[Xx*]*(?<last4>\\d{4})\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2}\\s+\\d{2}:\\d{2}:\\d{2})`,
  typeMode: "DEBIT",
  dateFormats: ["yy-MM-dd HH:mm:ss"],
};

export const SOUTHINDIAN_BANK_RULES: SeedRule[] = [
  SOUTHINDIAN_UPI_DEBIT_RULE,
  SOUTHINDIAN_UPI_CREDIT_RULE,
  SOUTHINDIAN_UPI_DEBIT_SIMPLE_RULE,
  SOUTHINDIAN_UPI_CREDIT_SIMPLE_RULE,
  SOUTHINDIAN_CARD_SPEND_RULE,
  SOUTHINDIAN_ATM_WITHDRAWAL_RULE,
  SOUTHINDIAN_DEBIT_RULE,
];

export async function seedsouthIndianBank(db: SQLiteDatabase): Promise<void> {
  const done = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM app_kv WHERE key = ?",
    [FLAG]
  );
  if (done) return;

  for (const pattern of SENDER_PATTERNS) {
    await db.runAsync(
      "INSERT OR IGNORE INTO sender_allowlist (id, pattern, label, enabled) VALUES (?, ?, ?, 1)",
      [newId(), pattern, "South Indian Bank"]
    );
  }

  let priority = 100;
  for (const r of SOUTHINDIAN_BANK_RULES) {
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

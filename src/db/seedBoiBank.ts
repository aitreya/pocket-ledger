import type { SQLiteDatabase } from "expo-sqlite";
import { newId } from "@/lib/id";
import type { SeedRule } from "./seedParsingRules";

/**
 * One-shot flag so this also retrofits installs whose
 * sender_allowlist/parsing_rules tables are already non-empty.
 */
const FLAG = "seed:boiBank:done";

const AMT = "[\\d,]+(?:\\.\\d+)?";

const SENDER_PATTERNS = ["*BOIIND*", "*BOIBNK*", "*BOI*"];
const SENDER_PATTERN = SENDER_PATTERNS.join("|");

/**
 * UPI debit: "Rs.200.00 debited A/cXX5468 and credited to SAI MISAL via UPI Ref No 315439383341 on 23Aug25. Call 18001031906, if not done by you. -BOI"
 */
export const BOI_UPI_DEBIT_RULE: SeedRule = {
  id: "boi-upi-debit-v1",
  label: "Bank of India UPI debit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `(?:Rs\\.?|INR)\\s*(?<amount>${AMT})\\s+debited\\s+(?:A\\/c\\s*)?(?<last4>[Xx*\\d]+)\\s+and\\s+credited\\s+to\\s+(?<merchant>.+?)\\s+via\\s+UPI\\s+Ref\\s+No\\.?\\s*(?<ref>\\d+)\\s+on\\s+(?<date>\\d{1,2}[A-Za-z]{3}\\d{2})`,
  typeMode: "DEBIT",
  dateFormats: ["ddMMMyy"],
};

/**
 * UPI credit: "Rs.200.00 credited A/cXX5468 and debited from SAI MISAL via UPI Ref No 315439383341 on 23Aug25."
 */
export const BOI_UPI_CREDIT_RULE: SeedRule = {
  id: "boi-upi-credit-v1",
  label: "Bank of India UPI credit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `(?:Rs\\.?|INR)\\s*(?<amount>${AMT})\\s+credited\\s+(?:A\\/c\\s*)?(?<last4>[Xx*\\d]+)\\s+and\\s+debited\\s+from\\s+(?<merchant>.+?)\\s+via\\s+UPI\\s+Ref\\s+No\\.?\\s*(?<ref>\\d+)\\s+on\\s+(?<date>\\d{1,2}[A-Za-z]{3}\\d{2})`,
  typeMode: "CREDIT",
  dateFormats: ["ddMMMyy"],
};

/**
 * ATM withdrawal: "withdrawn Rs.10,000.00 from A/cXX5468 through ATM at MUMBAI on 23Aug25. Ref No 123456."
 */
export const BOI_ATM_WITHDRAWAL_RULE: SeedRule = {
  id: "boi-atm-withdrawal-v1",
  label: "Bank of India ATM withdrawal",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `withdrawn\\s+(?:Rs\\.?|INR)\\s*(?<amount>${AMT})\\s+from\\s+(?:A\\/c\\s*)?(?<last4>[Xx*\\d]+)\\s+(?:at|through|via)\\s+(?<merchant>ATM(?:\\s+(?:at|in)\\s+[^.\\n]+?)?)\\s+on\\s+(?<date>\\d{1,2}[A-Za-z]{3}\\d{2})(?:[.,\\s]*Ref\\s+No\\.?\\s*(?<ref>\\d+))?`,
  typeMode: "DEBIT",
  dateFormats: ["ddMMMyy"],
};

/**
 * NEFT credit: "Rs.10000.00 credited A/cXX5468 By NEFTINWARD N123456/ABC ENTERPRISES on 23Aug25."
 */
export const BOI_NEFT_CREDIT_RULE: SeedRule = {
  id: "boi-neft-credit-v1",
  label: "Bank of India NEFT credit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `(?:Rs\\.?|INR)\\s*(?<amount>${AMT})\\s+credited\\s+(?:A\\/c\\s*)?(?<last4>[Xx*\\d]+)\\s+By\\s+NEFTINWARD\\s+(?<ref>[^\\/]+)\\/(?<merchant>.+?)\\s+on\\s+(?<date>\\d{1,2}[A-Za-z]{3}\\d{2})`,
  typeMode: "CREDIT",
  dateFormats: ["ddMMMyy"],
};

/**
 * Cash deposit: "Rs.5000.00 deposited in your account XX1234 via Cash Acceptor Machine on 23Aug25."
 */
export const BOI_CASH_DEPOSIT_RULE: SeedRule = {
  id: "boi-cash-deposit-v1",
  label: "Bank of India cash deposit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `(?:Rs\\.?|INR)\\s*(?<amount>${AMT})\\s+(?:cash\\s+)?deposited\\s+in\\s+your\\s+account\\s+(?<last4>[Xx*\\d]+)(?:\\s+via\\s+(?<merchant>Cash\\s+Acceptor\\s+Machine))?\\s+on\\s+(?<date>\\d{1,2}[A-Za-z]{3}\\d{2})`,
  typeMode: "CREDIT",
  merchantConst: "Cash Deposit",
  dateFormats: ["ddMMMyy"],
};

/**
 * UPI mandate debit via platform: "Rs.1,000.00 debited A/cXX1234 towards ICCL - Mutual Funds for Mandate Created via GROWW on 23Aug25. Ref No 1234567890."
 */
export const BOI_UPI_MANDATE_PLATFORM_DEBIT_RULE: SeedRule = {
  id: "boi-upi-mandate-platform-debit-v1",
  label: "Bank of India UPI mandate debit via platform",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `(?:Rs\\.?|INR)\\s*(?<amount>${AMT})\\s+debited\\s+(?:A\\/c\\s*)?(?<last4>[Xx*\\d]+)\\s+towards\\s+.+?\\s+for\\s+Mandate\\s+(?:Created\\s+)?via\\s+(?<merchant>[A-Za-z0-9]+)\\s+on\\s+(?<date>\\d{1,2}[A-Za-z]{3}\\d{2})(?:[.,\\s]*Ref\\s+No\\.?\\s*(?<ref>\\d+))?`,
  typeMode: "DEBIT",
  dateFormats: ["ddMMMyy"],
};

/**
 * UPI mandate debit: "Rs.1,000.00 debited A/cXX1234 towards ICCL - Mutual Funds - Autopay for Mandate Created on 23Aug25. Ref No 1234567890."
 */
export const BOI_UPI_MANDATE_DEBIT_RULE: SeedRule = {
  id: "boi-upi-mandate-debit-v1",
  label: "Bank of India UPI mandate debit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `(?:Rs\\.?|INR)\\s*(?<amount>${AMT})\\s+debited\\s+(?:A\\/c\\s*)?(?<last4>[Xx*\\d]+)\\s+towards\\s+(?<merchant>[^,\\n]+?)(?:\\s*-\\s*Autopa[A-Za-z]*)?\\s+for\\s+Mandate\\s+(?:Created\\s+)?on\\s+(?<date>\\d{1,2}[A-Za-z]{3}\\d{2})(?:[.,\\s]*Ref\\s+No\\.?\\s*(?<ref>\\d+))?`,
  typeMode: "DEBIT",
  dateFormats: ["ddMMMyy"],
};

/**
 * Generic debit: "Rs.1,500.00 debited A/cXX5468 to AMAZON on 23Aug25. Ref No 123456."
 */
export const BOI_GENERIC_DEBIT_RULE: SeedRule = {
  id: "boi-generic-debit-v1",
  label: "Bank of India generic debit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `^(?!.*via\\s+UPI)(?!.*Mandate)(?:Rs\\.?|INR)\\s*(?<amount>${AMT})\\s+debited\\s+(?:A\\/c\\s*)?(?<last4>[Xx*\\d]+)(?:\\s+(?:and\\s+credited\\s+to|towards|to)\\s+(?<merchant>[^.\\n]+?)(?:\\s+(?:via|Ref|No)[^.\\n]*?)?)?\\s+on\\s+(?<date>\\d{1,2}[A-Za-z]{3}\\d{2})(?:[.,\\s]*Ref\\s+No\\.?\\s*(?<ref>\\d+))?`,
  typeMode: "DEBIT",
  dateFormats: ["ddMMMyy"],
};

/**
 * Generic credit: "Rs.10,000.00 credited A/cXX5468 from BOSS on 23Aug25. Ref No 123456."
 */
export const BOI_GENERIC_CREDIT_RULE: SeedRule = {
  id: "boi-generic-credit-v1",
  label: "Bank of India generic credit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `^(?!.*By\\s+NEFTINWARD)(?!.*via\\s+UPI)(?:Rs\\.?|INR)\\s*(?<amount>${AMT})\\s+credited\\s+(?:A\/c\\s*)?(?<last4>[Xx*\\d]+)(?:\\s+(?:and\\s+debited\\s+from|from|by)\\s+(?<merchant>[^.\\n]+?)(?:\\s+(?:via|Ref|No)[^.\\n]*?)?)?\\s+on\\s+(?<date>\\d{1,2}[A-Za-z]{3}\\d{2})(?:[.,\\s]*Ref\\s+No\\.?\\s*(?<ref>\\d+))?`,
  typeMode: "CREDIT",
  dateFormats: ["ddMMMyy"],
};

export const BOI_BANK_RULES: SeedRule[] = [
  BOI_UPI_DEBIT_RULE,
  BOI_UPI_CREDIT_RULE,
  BOI_ATM_WITHDRAWAL_RULE,
  BOI_NEFT_CREDIT_RULE,
  BOI_CASH_DEPOSIT_RULE,
  BOI_UPI_MANDATE_PLATFORM_DEBIT_RULE,
  BOI_UPI_MANDATE_DEBIT_RULE,
  BOI_GENERIC_DEBIT_RULE,
  BOI_GENERIC_CREDIT_RULE,
];

export async function seedBoiBank(db: SQLiteDatabase): Promise<void> {
  const done = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM app_kv WHERE key = ?",
    [FLAG]
  );
  if (done) return;

  for (const pattern of SENDER_PATTERNS) {
    await db.runAsync(
      "INSERT OR IGNORE INTO sender_allowlist (id, pattern, label, enabled) VALUES (?, ?, ?, 1)",
      [newId(), pattern, "Bank of India"]
    );
  }

  let priority = 100;
  for (const r of BOI_BANK_RULES) {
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

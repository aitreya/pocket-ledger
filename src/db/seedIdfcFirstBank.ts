import type { SQLiteDatabase } from "expo-sqlite";
import { newId } from "@/lib/id";
import type { SeedRule } from "./seedParsingRules";

/**
 * One-shot flag so this also retrofits installs whose
 * sender_allowlist/parsing_rules tables are already non-empty.
 */
const FLAG = "seed:idfcFirstBank:done";

const AMT = "[\\d,]+(?:\\.\\d+)?";

const SENDER_PATTERNS = ["*IDFCBK*", "*IDFCFB*", "*IDFC*"];
const SENDER_PATTERN = SENDER_PATTERNS.join("|");

export const IDFCFIRST_AC_UPI_DEBIT_RULE: SeedRule = {
  id: "idfcfirst-ac-upi-debit-v1",
  label: "IDFC First Bank UPI debit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Your A\\/c\\s+(?<last4>[Xx*\\d]+)\\s+is\\s+debited\\s+by\\s+(?:INR|Rs\\.?)\\s*(?<amount>${AMT})\\s+on\\s+(?<date>\\d{2}\\/\\d{2}\\/\\d{2,4}\\s+\\d{2}:\\d{2})(?:[.,;]?\\s*New Bal\\s*:\\s*(?:INR|Rs\\.?)\\s*[0-9,]+(?:\\.\\d{2})?)?[.,;]?\\s*UPI[:/]\\s*(?<ref>\\d+)(?:\\s+(?:to|at)\\s+(?<merchant>\\S+@[a-zA-Z0-9.-]+))?`,
  typeMode: "DEBIT",
  dateFormats: ["dd/MM/yy HH:mm", "dd/MM/yyyy HH:mm"],
};

export const IDFCFIRST_AC_UPI_CREDIT_RULE: SeedRule = {
  id: "idfcfirst-ac-upi-credit-v1",
  label: "IDFC First Bank UPI credit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Your A\\/c\\s+(?<last4>[Xx*\\d]+)\\s+is\\s+credited\\s+by\\s+(?:INR|Rs\\.?)\\s*(?<amount>${AMT})\\s+on\\s+(?<date>\\d{2}\\/\\d{2}\\/\\d{2,4}\\s+\\d{2}:\\d{2})(?:[.,;]?\\s*New Bal\\s*:\\s*(?:INR|Rs\\.?)\\s*[0-9,]+(?:\\.\\d{2})?)?[.,;]?\\s*UPI[:/]\\s*(?<ref>\\d+)(?:\\s+(?:from|at)\\s+(?<merchant>\\S+@[a-zA-Z0-9.-]+))?`,
  typeMode: "CREDIT",
  dateFormats: ["dd/MM/yy HH:mm", "dd/MM/yyyy HH:mm"],
};

export const IDFCFIRST_AC_MERCHANT_DEBIT_RULE: SeedRule = {
  id: "idfcfirst-ac-merchant-debit-v1",
  label: "IDFC First Bank merchant debit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Your A\\/c\\s+(?<last4>[Xx*\\d]+)\\s+is\\s+debited\\s+by\\s+(?:INR|Rs\\.?)\\s*(?<amount>${AMT})\\s+on\\s+(?<date>\\d{2}\\/\\d{2}\\/\\d{2,4}\\s+\\d{2}:\\d{2})(?:[.,;]?\\s*New Bal\\s*:\\s*(?:INR|Rs\\.?)\\s*[0-9,]+(?:\\.\\d{2})?)?[.,;]?\\s*(?<merchant>[A-Za-z0-9\\s&.-]+?)\\s+credited`,
  typeMode: "DEBIT",
  dateFormats: ["dd/MM/yy HH:mm", "dd/MM/yyyy HH:mm"],
};

export const IDFCFIRST_CARD_SPEND_RULE: SeedRule = {
  id: "idfcfirst-card-spend-v1",
  label: "IDFC First Bank card spend",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Transaction Successful!\\s+[A-Za-z]{3}\\s+(?<amount>${AMT})\\s+spent on your IDFC FIRST Bank Credit Card ending\\s+(?<last4>[Xx*\\d]+)\\s+at\\s+(?<merchant>.+?)\\s+on\\s+(?<date>\\d{2}-[A-Za-z]{3}-\\d{4})`,
  typeMode: "DEBIT",
  dateFormats: ["dd-MMM-yyyy"],
};

export const IDFCFIRST_AC_DEBIT_FALLBACK_RULE: SeedRule = {
  id: "idfcfirst-ac-debit-fallback-v1",
  label: "IDFC First Bank account debit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Your A\\/c\\s+(?<last4>[Xx*\\d]+)\\s+is\\s+debited\\s+by\\s+(?:INR|Rs\\.?)\\s*(?<amount>${AMT})\\s+on\\s+(?<date>\\d{2}\\/\\d{2}\\/\\d{2,4}\\s+\\d{2}:\\d{2})`,
  typeMode: "DEBIT",
  dateFormats: ["dd/MM/yy HH:mm", "dd/MM/yyyy HH:mm"],
};

export const IDFCFIRST_AC_CREDIT_FALLBACK_RULE: SeedRule = {
  id: "idfcfirst-ac-credit-fallback-v1",
  label: "IDFC First Bank account credit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Your A\\/c\\s+(?<last4>[Xx*\\d]+)\\s+is\\s+credited\\s+by\\s+(?:INR|Rs\\.?)\\s*(?<amount>${AMT})\\s+on\\s+(?<date>\\d{2}\\/\\d{2}\\/\\d{2,4}\\s+\\d{2}:\\d{2})`,
  typeMode: "CREDIT",
  dateFormats: ["dd/MM/yy HH:mm", "dd/MM/yyyy HH:mm"],
};

export const IDFCFIRST_AC_INTEREST_CREDIT_RULE: SeedRule = {
  id: "idfcfirst-ac-interest-credit-v1",
  label: "IDFC First Bank interest credit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Your A\\/c\\s+(?<last4>[Xx*\\d]+)\\s+is\\s+credited\\s+with\\s+interest\\s+of\\s+(?:INR|Rs\\.?)\\s*(?<amount>${AMT})\\s+(?:for\\s+monthly\\s+interest\\s+)?on\\s+(?<date>\\d{2}\\/\\d{2}\\/\\d{2,4}\\s+\\d{2}:\\d{2})(?:[.,;]?\\s*New Bal\\s*:\\s*(?:INR|Rs\\.?)\\s*[0-9,]+(?:\\.\\d{2})?)?[.,;]?\\s*(?:for\\s+monthly\\s+interest)?`,
  typeMode: "CREDIT",
  merchantConst: "Interest Credit",
  dateFormats: ["dd/MM/yy HH:mm", "dd/MM/yyyy HH:mm"],
};

export const IDFCFIRST_AC_ATM_WITHDRAWAL_RULE: SeedRule = {
  id: "idfcfirst-ac-atm-withdrawal-v1",
  label: "IDFC First Bank ATM withdrawal",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Your A\\/c\\s+(?<last4>[Xx*\\d]+)\\s+is\\s+debited\\s+by\\s+(?:INR|Rs\\.?)\\s*(?<amount>${AMT})\\s+on\\s+(?<date>\\d{2}\\/\\d{2}\\/\\d{2,4}\\s+\\d{2}:\\d{2})(?:[.,;]?\\s*New Bal\\s*:\\s*(?:INR|Rs\\.?)\\s*[0-9,]+(?:\\.\\d{2})?)?[.,;]?\\s*for\\s+ATM\\s+(?:cash\\s+)?withdrawal(?:\\s+at\\s+(?<merchant>ATM\\s+[A-Z0-9]+))?`,
  typeMode: "DEBIT",
  merchantConst: "ATM Transaction",
  dateFormats: ["dd/MM/yy HH:mm", "dd/MM/yyyy HH:mm"],
};

export const IDFCFIRST_AC_CASH_DEPOSIT_RULE: SeedRule = {
  id: "idfcfirst-ac-cash-deposit-v1",
  label: "IDFC First Bank cash deposit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Your A\\/c\\s+(?<last4>[Xx*\\d]+)\\s+is\\s+credited\\s+(?:by|with)\\s+(?:INR|Rs\\.?)\\s*(?<amount>${AMT})\\s+on\\s+(?<date>\\d{2}\\/\\d{2}\\/\\d{2,4}\\s+\\d{2}:\\d{2})(?:[.,;]?\\s*New Bal\\s*:\\s*(?:INR|Rs\\.?)\\s*[0-9,]+(?:\\.\\d{2})?)?[.,;]?\\s*for\\s+Cash\\s+Deposit(?:\\s+at\\s+(?<merchant>ATM\\s+[A-Z0-9]+))?`,
  typeMode: "CREDIT",
  merchantConst: "Cash Deposit",
  dateFormats: ["dd/MM/yy HH:mm", "dd/MM/yyyy HH:mm"],
};

export const IDFCFIRST_AC_IMPS_DEBIT_RULE: SeedRule = {
  id: "idfcfirst-ac-imps-debit-v1",
  label: "IDFC First Bank IMPS debit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Your A\\/c\\s+(?<last4>[Xx*\\d]+)\\s+is\\s+debited\\s+by\\s+(?:INR|Rs\\.?)\\s*(?<amount>${AMT})\\s+on\\s+(?<date>\\d{2}\\/\\d{2}\\/\\d{2,4}\\s+\\d{2}:\\d{2})(?:[.,;]?\\s*New Bal\\s*:\\s*(?:INR|Rs\\.?)\\s*[0-9,]+(?:\\.\\d{2})?)?[.,;]?\\s*IMPS(?:\\s+(?:to|at)\\s+mobile\\s+(?<merchant>[Xx*\\d]+))?[:\\s]+(?:Ref\\s+no\\s+)?(?<ref>\\d+)`,
  typeMode: "DEBIT",
  merchantConst: "IMPS Transfer",
  dateFormats: ["dd/MM/yy HH:mm", "dd/MM/yyyy HH:mm"],
};

export const IDFCFIRST_AC_IMPS_CREDIT_RULE: SeedRule = {
  id: "idfcfirst-ac-imps-credit-v1",
  label: "IDFC First Bank IMPS credit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Your A\\/c\\s+(?<last4>[Xx*\\d]+)\\s+is\\s+credited\\s+(?:by|with)\\s+(?:INR|Rs\\.?)\\s*(?<amount>${AMT})\\s+on\\s+(?<date>\\d{2}\\/\\d{2}\\/\\d{2,4}\\s+\\d{2}:\\d{2})(?:[.,;]?\\s*New Bal\\s*:\\s*(?:INR|Rs\\.?)\\s*[0-9,]+(?:\\.\\d{2})?)?[.,;]?\\s*IMPS(?:\\s+(?:from|at)\\s+mobile\\s+(?<merchant>[Xx*\\d]+))?[:\\s]+(?:Ref\\s+no\\s+)?(?<ref>\\d+)`,
  typeMode: "CREDIT",
  merchantConst: "IMPS Transfer",
  dateFormats: ["dd/MM/yy HH:mm", "dd/MM/yyyy HH:mm"],
};

export const IDFCFIRST_AC_NEFT_DEBIT_RULE: SeedRule = {
  id: "idfcfirst-ac-neft-debit-v1",
  label: "IDFC First Bank NEFT debit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Your A\\/c\\s+(?<last4>[Xx*\\d]+)\\s+is\\s+debited\\s+by\\s+(?:INR|Rs\\.?)\\s*(?<amount>${AMT})\\s+on\\s+(?<date>\\d{2}\\/\\d{2}\\/\\d{2,4}\\s+\\d{2}:\\d{2})(?:[.,;]?\\s*New Bal\\s*:\\s*(?:INR|Rs\\.?)\\s*[0-9,]+(?:\\.\\d{2})?)?[.,;]?\\s*NEFT[:\\s]+(?:txn\\s+)?(?:id|ref|no)?\\s*(?<ref>[A-Z0-9]+)`,
  typeMode: "DEBIT",
  merchantConst: "NEFT Transfer",
  dateFormats: ["dd/MM/yy HH:mm", "dd/MM/yyyy HH:mm"],
};

export const IDFCFIRST_AC_NEFT_CREDIT_RULE: SeedRule = {
  id: "idfcfirst-ac-neft-credit-v1",
  label: "IDFC First Bank NEFT credit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Your A\\/c\\s+(?<last4>[Xx*\\d]+)\\s+is\\s+credited\\s+(?:by|with)\\s+(?:INR|Rs\\.?)\\s*(?<amount>${AMT})\\s+on\\s+(?<date>\\d{2}\\/\\d{2}\\/\\d{2,4}\\s+\\d{2}:\\d{2})(?:[.,;]?\\s*New Bal\\s*:\\s*(?:INR|Rs\\.?)\\s*[0-9,]+(?:\\.\\d{2})?)?[.,;]?\\s*NEFT[:\\s]+(?:txn\\s+)?(?:id|ref|no)?\\s*(?<ref>[A-Z0-9]+)`,
  typeMode: "CREDIT",
  merchantConst: "NEFT Transfer",
  dateFormats: ["dd/MM/yy HH:mm", "dd/MM/yyyy HH:mm"],
};

export const IDFCFIRST_AC_RTGS_DEBIT_RULE: SeedRule = {
  id: "idfcfirst-ac-rtgs-debit-v1",
  label: "IDFC First Bank RTGS debit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Your A\\/c\\s+(?<last4>[Xx*\\d]+)\\s+is\\s+debited\\s+by\\s+(?:INR|Rs\\.?)\\s*(?<amount>${AMT})\\s+on\\s+(?<date>\\d{2}\\/\\d{2}\\/\\d{2,4}\\s+\\d{2}:\\d{2})(?:[.,;]?\\s*New Bal\\s*:\\s*(?:INR|Rs\\.?)\\s*[0-9,]+(?:\\.\\d{2})?)?[.,;]?\\s*RTGS[:\\s]+(?:txn\\s+)?(?:id|ref|no)?\\s*(?<ref>[A-Z0-9]+)`,
  typeMode: "DEBIT",
  merchantConst: "RTGS Transfer",
  dateFormats: ["dd/MM/yy HH:mm", "dd/MM/yyyy HH:mm"],
};

export const IDFCFIRST_AC_RTGS_CREDIT_RULE: SeedRule = {
  id: "idfcfirst-ac-rtgs-credit-v1",
  label: "IDFC First Bank RTGS credit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Your A\\/c\\s+(?<last4>[Xx*\\d]+)\\s+is\\s+credited\\s+(?:by|with)\\s+(?:INR|Rs\\.?)\\s*(?<amount>${AMT})\\s+on\\s+(?<date>\\d{2}\\/\\d{2}\\/\\d{2,4}\\s+\\d{2}:\\d{2})(?:[.,;]?\\s*New Bal\\s*:\\s*(?:INR|Rs\\.?)\\s*[0-9,]+(?:\\.\\d{2})?)?[.,;]?\\s*RTGS[:\\s]+(?:txn\\s+)?(?:id|ref|no)?\\s*(?<ref>[A-Z0-9]+)`,
  typeMode: "CREDIT",
  merchantConst: "RTGS Transfer",
  dateFormats: ["dd/MM/yy HH:mm", "dd/MM/yyyy HH:mm"],
};

export const IDFC_FIRST_BANK_RULES: SeedRule[] = [
  IDFCFIRST_AC_UPI_DEBIT_RULE,
  IDFCFIRST_AC_UPI_CREDIT_RULE,
  IDFCFIRST_AC_MERCHANT_DEBIT_RULE,
  IDFCFIRST_CARD_SPEND_RULE,
  IDFCFIRST_AC_INTEREST_CREDIT_RULE,
  IDFCFIRST_AC_ATM_WITHDRAWAL_RULE,
  IDFCFIRST_AC_CASH_DEPOSIT_RULE,
  IDFCFIRST_AC_IMPS_DEBIT_RULE,
  IDFCFIRST_AC_IMPS_CREDIT_RULE,
  IDFCFIRST_AC_NEFT_DEBIT_RULE,
  IDFCFIRST_AC_NEFT_CREDIT_RULE,
  IDFCFIRST_AC_RTGS_DEBIT_RULE,
  IDFCFIRST_AC_RTGS_CREDIT_RULE,
  IDFCFIRST_AC_DEBIT_FALLBACK_RULE,
  IDFCFIRST_AC_CREDIT_FALLBACK_RULE,
];

export async function seedIdfcFirstBank(db: SQLiteDatabase): Promise<void> {
  const done = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM app_kv WHERE key = ?",
    [FLAG]
  );
  if (done) return;

  for (const pattern of SENDER_PATTERNS) {
    await db.runAsync(
      "INSERT OR IGNORE INTO sender_allowlist (id, pattern, label, enabled) VALUES (?, ?, ?, 1)",
      [newId(), pattern, "IDFC First Bank"]
    );
  }

  let priority = 100;
  for (const r of IDFC_FIRST_BANK_RULES) {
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

import type { SQLiteDatabase } from "expo-sqlite";
import { newId } from "@/lib/id";
import type { SeedRule } from "./seedParsingRules";

/**
 * One-shot flag so this also retrofits installs whose
 * sender_allowlist/parsing_rules tables are already non-empty.
 */
const FLAG = "seed:pnbBank:done";

const AMT = "[\\d,]+(?:\\.\\d+)?";

const SENDER_PATTERNS = ["*PNBBNK*", "*PUNBN*", "*PNBSMS*", "*PNB*", "*PUNJAB NATIONAL BANK*"];
const SENDER_PATTERN = SENDER_PATTERNS.join("|");

export const PNB_UPI_DEBIT_RULE: SeedRule = {
  id: "pnb-upi-debit-v1",
  label: "PNB UPI debit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `A\\/c\\s+(?:no\\.?\\s*)?(?<last4>[Xx*\\d]+)\\s+(?:is\\s+)?debited\\s+(?:for\\s+|with\\s+)?(?:Rs\\.?|INR)\\s*(?<amount>${AMT})\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2,4})\\s+(?:by|trf\\s+to)\\s+UPI:\\s*(?<ref>\\d+)`,
  typeMode: "DEBIT",
  merchantConst: "UPI Transaction",
  dateFormats: ["dd-MM-yy", "dd-MM-yyyy"],
};

export const PNB_UPI_CREDIT_V1_RULE: SeedRule = {
  id: "pnb-upi-credit-v1",
  label: "PNB UPI credit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `A\\/c\\s+(?:no\\.?\\s*)?(?<last4>[Xx*\\d]+)\\s+(?:has\\s+been\\s+)?credited\\s+(?:with\\s+)?(?:Rs\\.?|INR)\\s*(?<amount>${AMT})\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2,4})\\s+(?:by|from)\\s+UPI:\\s*(?<ref>\\d+)`,
  typeMode: "CREDIT",
  merchantConst: "UPI Transaction",
  dateFormats: ["dd-MM-yy", "dd-MM-yyyy"],
};

export const PNB_UPI_CREDIT_V2_RULE: SeedRule = {
  id: "pnb-upi-credit-v2",
  label: "PNB UPI credit (amount leading)",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `(?:Rs\\.?|INR)\\s*(?<amount>${AMT})\\s+(?:has\\s+been\\s+)?credited\\s+(?:to\\s+)?A\\/c\\s+(?:no\\.?\\s*)?(?<last4>[Xx*\\d]+)\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2,4})\\s+(?:by|from)\\s+UPI:\\s*(?<ref>\\d+)`,
  typeMode: "CREDIT",
  merchantConst: "UPI Transaction",
  dateFormats: ["dd-MM-yy", "dd-MM-yyyy"],
};

export const PNB_CARD_SPEND_V1_RULE: SeedRule = {
  id: "pnb-card-spend-v1",
  label: "PNB card spend",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `A\\/c\\s+(?:no\\.?\\s*)?(?<last4>[Xx*\\d]+)\\s+debited\\s+(?:for\\s+|with\\s+)?(?:Rs\\.?|INR)\\s*(?<amount>${AMT})\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2,4})\\s+thru\\s+(?<merchant>card\\s+[Xx*\\d]+)`,
  typeMode: "DEBIT",
  dateFormats: ["dd-MM-yy", "dd-MM-yyyy"],
};

export const PNB_CARD_SPEND_V2_RULE: SeedRule = {
  id: "pnb-card-spend-v2",
  label: "PNB card spend (spent on card)",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Rs\\.?\\s*(?<amount>${AMT})\\s+spent\\s+on\\s+PNB\\s+(?:Debit|Credit)\\s+Card\\s+(?<last4>[Xx*\\d]+)\\s+at\\s+(?<merchant>.+?)\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2,4})`,
  typeMode: "DEBIT",
  dateFormats: ["dd-MM-yy", "dd-MM-yyyy"],
};

export const PNB_ATM_WITHDRAWAL_RULE: SeedRule = {
  id: "pnb-atm-withdrawal-v1",
  label: "PNB ATM withdrawal",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Rs\\.?\\s*(?<amount>${AMT})\\s+withdrawn\\s+(?:from|using)\\s+A\\/c\\s+(?<last4>[Xx*\\d]+)\\s+(?:through|at|via)\\s+PNB ATM\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2,4})`,
  typeMode: "DEBIT",
  merchantConst: "PNB ATM Withdrawal",
  dateFormats: ["dd-MM-yy", "dd-MM-yyyy"],
};

export const PNB_IMPS_DEBIT_RULE: SeedRule = {
  id: "pnb-imps-debit-v1",
  label: "PNB IMPS debit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `A\\/c\\s+(?:no\\.?\\s*)?(?<last4>[Xx*\\d]+)\\s+debited\\s+(?:for\\s+|with\\s+)?(?:Rs\\.?|INR)\\s*(?<amount>${AMT})\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2,4})\\s+by\\s+IMPS\\s+Ref\\s+(?:no\\.?\\s*)?(?<ref>\\d+)`,
  typeMode: "DEBIT",
  merchantConst: "IMPS Transfer",
  dateFormats: ["dd-MM-yy", "dd-MM-yyyy"],
};

export const PNB_NEFT_DEBIT_RULE: SeedRule = {
  id: "pnb-neft-debit-v1",
  label: "PNB NEFT debit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `A\\/c\\s+(?:no\\.?\\s*)?(?<last4>[Xx*\\d]+)\\s+debited\\s+(?:for\\s+|with\\s+)?(?:Rs\\.?|INR)\\s*(?<amount>${AMT})\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2,4})\\s+by\\s+NEFT\\s+Ref\\s+No\\.\\s*(?<ref>[A-Z0-9]+)`,
  typeMode: "DEBIT",
  merchantConst: "NEFT Transfer",
  dateFormats: ["dd-MM-yy", "dd-MM-yyyy"],
};

export const PNB_AUTOPAY_DEBIT_RULE: SeedRule = {
  id: "pnb-autopay-debit-v1",
  label: "PNB Auto-Pay debit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `auto\\s+pay\\s+(?:facility\\s+)?activated\\s+from\\s+(?<merchant>[^.]+?)\\.\\s+An\\s+initial\\s+amount\\s+of\\s+(?:Rs\\.?|INR)\\s*(?<amount>${AMT})\\s+has\\s+been\\s+debited\\s+from\\s+A\\/c\\s+(?<last4>[Xx*\\d]+)\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2,4})`,
  typeMode: "DEBIT",
  dateFormats: ["dd-MM-yy", "dd-MM-yyyy"],
};

export const PNB_UPI_DEBIT_REF_ID_RULE: SeedRule = {
  id: "pnb-upi-debit-ref-id-v1",
  label: "PNB UPI debit (Ref ID)",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `A\\/c\\s+(?:no\\.?\\s*)?(?<last4>[Xx*\\d]+)\\s+(?:is\\s+)?debited\\s+(?:for\\s+|with\\s+)?(?:Rs\\.?|INR)\\s*(?<amount>${AMT})\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2,4})\\s+(?:by|trf\\s+to)\\s+UPI\\s+Ref\\s+ID:?\\s*(?<ref>\\d+)`,
  typeMode: "DEBIT",
  merchantConst: "UPI Transaction",
  dateFormats: ["dd-MM-yy", "dd-MM-yyyy"],
};

export const PNB_UPI_CREDIT_V1_REF_ID_RULE: SeedRule = {
  id: "pnb-upi-credit-v1-ref-id-v1",
  label: "PNB UPI credit (Ref ID)",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `A\\/c\\s+(?:no\\.?\\s*)?(?<last4>[Xx*\\d]+)\\s+(?:has\\s+been\\s+)?credited\\s+(?:with\\s+)?(?:Rs\\.?|INR)\\s*(?<amount>${AMT})\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2,4})\\s+(?:by|from)\\s+UPI\\s+Ref\\s+ID:?\\s*(?<ref>\\d+)`,
  typeMode: "CREDIT",
  merchantConst: "UPI Transaction",
  dateFormats: ["dd-MM-yy", "dd-MM-yyyy"],
};

export const PNB_UPI_CREDIT_V2_REF_ID_RULE: SeedRule = {
  id: "pnb-upi-credit-v2-ref-id-v1",
  label: "PNB UPI credit (amount leading, Ref ID)",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `(?:Rs\\.?|INR)\\s*(?<amount>${AMT})\\s+(?:has\\s+been\\s+)?credited\\s+(?:to\\s+)?A\\/c\\s+(?:no\\.?\\s*)?(?<last4>[Xx*\\d]+)\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2,4})\\s+(?:by|from)\\s+UPI\\s+Ref\\s+ID:?\\s*(?<ref>\\d+)`,
  typeMode: "CREDIT",
  merchantConst: "UPI Transaction",
  dateFormats: ["dd-MM-yy", "dd-MM-yyyy"],
};

export const PNB_IMPS_DEBIT_V2_RULE: SeedRule = {
  id: "pnb-imps-debit-v2-v1",
  label: "PNB IMPS debit (flexible ref)",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `A\\/c\\s+(?:no\\.?\\s*)?(?<last4>[Xx*\\d]+)\\s+debited\\s+(?:for\\s+|with\\s+)?(?:Rs\\.?|INR)\\s*(?<amount>${AMT})\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2,4})\\s+by\\s+IMPS\\s+[^0-9]*?(?<ref>\\d{12,})`,
  typeMode: "DEBIT",
  merchantConst: "IMPS Transfer",
  dateFormats: ["dd-MM-yy", "dd-MM-yyyy"],
};

export const PNB_NEFT_DEBIT_V2_RULE: SeedRule = {
  id: "pnb-neft-debit-v2-v1",
  label: "PNB NEFT debit (flexible ref)",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `A\\/c\\s+(?:no\\.?\\s*)?(?<last4>[Xx*\\d]+)\\s+debited\\s+(?:for\\s+|with\\s+)?(?:Rs\\.?|INR)\\s*(?<amount>${AMT})\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2,4})\\s+by\\s+NEFT\\s+(?:Ref\\s+)?(?:no\\.?\\s*)?(?<ref>[A-Z0-9]+)`,
  typeMode: "DEBIT",
  merchantConst: "NEFT Transfer",
  dateFormats: ["dd-MM-yy", "dd-MM-yyyy"],
};

export const PNB_IMPS_CREDIT_RULE: SeedRule = {
  id: "pnb-imps-credit-v1",
  label: "PNB IMPS credit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `A\\/c\\s+(?:no\\.?\\s*)?(?<last4>[Xx*\\d]+)\\s+(?:has\\s+been\\s+)?credited\\s+(?:for\\s+|with\\s+)?(?:Rs\\.?|INR)\\s*(?<amount>${AMT})\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2,4})\\s+by\\s+IMPS\\s+[^0-9]*?(?<ref>\\d{12,})`,
  typeMode: "CREDIT",
  merchantConst: "IMPS Transfer",
  dateFormats: ["dd-MM-yy", "dd-MM-yyyy"],
};

export const PNB_IMPS_CREDIT_V2_RULE: SeedRule = {
  id: "pnb-imps-credit-v2-v1",
  label: "PNB IMPS credit (amount leading)",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `(?:Rs\\.?|INR)\\s*(?<amount>${AMT})\\s+(?:has\\s+been\\s+)?credited\\s+(?:to\\s+)?A\\/c\\s+(?:no\\.?\\s*)?(?<last4>[Xx*\\d]+)\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2,4})\\s+by\\s+IMPS\\s+[^0-9]*?(?<ref>\\d{12,})`,
  typeMode: "CREDIT",
  merchantConst: "IMPS Transfer",
  dateFormats: ["dd-MM-yy", "dd-MM-yyyy"],
};

export const PNB_NEFT_CREDIT_RULE: SeedRule = {
  id: "pnb-neft-credit-v1",
  label: "PNB NEFT credit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `A\\/c\\s+(?:no\\.?\\s*)?(?<last4>[Xx*\\d]+)\\s+(?:has\\s+been\\s+)?credited\\s+(?:for\\s+|with\\s+)?(?:Rs\\.?|INR)\\s*(?<amount>${AMT})\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2,4})\\s+by\\s+NEFT\\s+(?:Ref\\s+)?(?:no\\.?\\s*)?(?<ref>[A-Z0-9]+)`,
  typeMode: "CREDIT",
  merchantConst: "NEFT Transfer",
  dateFormats: ["dd-MM-yy", "dd-MM-yyyy"],
};

export const PNB_NEFT_CREDIT_V2_RULE: SeedRule = {
  id: "pnb-neft-credit-v2-v1",
  label: "PNB NEFT credit (amount leading)",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `(?:Rs\\.?|INR)\\s*(?<amount>${AMT})\\s+(?:has\\s+been\\s+)?credited\\s+(?:to\\s+)?A\\/c\\s+(?:no\\.?\\s*)?(?<last4>[Xx*\\d]+)\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2,4})\\s+by\\s+NEFT\\s+(?:Ref\\s+)?(?:no\\.?\\s*)?(?<ref>[A-Z0-9]+)`,
  typeMode: "CREDIT",
  merchantConst: "NEFT Transfer",
  dateFormats: ["dd-MM-yy", "dd-MM-yyyy"],
};

export const PNB_UPI_MANDATE_DEBIT_RULE: SeedRule = {
  id: "pnb-upi-mandate-debit-v1",
  label: "PNB UPI mandate debit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `A\\/c\\s+(?:no\\.?\\s*)?(?<last4>[Xx*\\d]+)\\s+(?:is\\s+)?debited\\s+(?:for\\s+|with\\s+)?(?:Rs\\.?|INR)\\s*(?<amount>${AMT})\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2,4})\\s+thru\\s+UPI-Mandate\\s+towards\\s+(?<merchant>.+?)\\s+for\\s+(?:Rs\\.?|INR)`,
  typeMode: "DEBIT",
  dateFormats: ["dd-MM-yy", "dd-MM-yyyy"],
};

export const PNB_BANK_RULES: SeedRule[] = [
  PNB_UPI_DEBIT_RULE,
  PNB_UPI_CREDIT_V1_RULE,
  PNB_UPI_CREDIT_V2_RULE,
  PNB_CARD_SPEND_V1_RULE,
  PNB_CARD_SPEND_V2_RULE,
  PNB_ATM_WITHDRAWAL_RULE,
  PNB_IMPS_DEBIT_RULE,
  PNB_NEFT_DEBIT_RULE,
  PNB_AUTOPAY_DEBIT_RULE,
  PNB_UPI_DEBIT_REF_ID_RULE,
  PNB_UPI_CREDIT_V1_REF_ID_RULE,
  PNB_UPI_CREDIT_V2_REF_ID_RULE,
  PNB_IMPS_DEBIT_V2_RULE,
  PNB_NEFT_DEBIT_V2_RULE,
  PNB_IMPS_CREDIT_RULE,
  PNB_IMPS_CREDIT_V2_RULE,
  PNB_NEFT_CREDIT_RULE,
  PNB_NEFT_CREDIT_V2_RULE,
  PNB_UPI_MANDATE_DEBIT_RULE,
];

export async function seedPnbBank(db: SQLiteDatabase): Promise<void> {
  const done = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM app_kv WHERE key = ?",
    [FLAG]
  );
  if (done) return;

  for (const pattern of SENDER_PATTERNS) {
    await db.runAsync(
      "INSERT OR IGNORE INTO sender_allowlist (id, pattern, label, enabled) VALUES (?, ?, ?, 1)",
      [newId(), pattern, "Punjab National Bank"]
    );
  }

  let priority = 100;
  for (const r of PNB_BANK_RULES) {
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

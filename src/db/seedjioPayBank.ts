import type { SQLiteDatabase } from "expo-sqlite";
import { newId } from "@/lib/id";
import type { SeedRule } from "./seedParsingRules";

/**
 * One-shot flag so this also retrofits installs whose
 * sender_allowlist/parsing_rules tables are already non-empty.
 */
const FLAG = "seed:jioPayBank:done";

const AMT = "[\\d,]+(?:\\.\\d+)?";

const SENDER_PATTERNS = ["*JIOPAY*"];
const SENDER_PATTERN = SENDER_PATTERNS.join("|");

/**
 * JioPay Recharge Rule:
 * E.g. "Recharge successful for Jio Number: 9876543210. Plan Name : 249.00. Transaction ID: BR000CAUBYON"
 */
export const JIOPAY_RECHARGE_RULE: SeedRule = {
  id: "jioPay-recharge-v1",
  label: "JioPay Recharge",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Recharge\\s+successful\\s+for\\s+Jio\\s+Number\\s*:\\s*\\d{10}\\.?\\s*Plan\\s+Name\\s*:\\s*(?<amount>${AMT})\\.?\\s*(?:Transaction\\s+ID\\s*:\\s*(?<ref>[A-Z0-9]+))?`,
  typeMode: "CREDIT",
  merchantConst: "Jio Recharge",
};

/**
 * JioPay Specific Recharge Rule (Mobile, DTH, Data, etc.):
 * E.g. "Mobile Recharge successful of Rs. 249.00. Transaction ID: BR000CAUBYON"
 */
export const JIOPAY_SPECIFIC_RECHARGE_RULE: SeedRule = {
  id: "jioPay-specific-recharge-v1",
  label: "JioPay Specific Recharge",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `(?<merchant>[A-Za-z ]+?\\s+Recharge)\\s+successful\\s+(?:of|for)\\s+Rs\\.?\\s*(?<amount>${AMT})\\.?\\s*(?:Transaction\\s+ID\\s*:\\s*(?<ref>[A-Z0-9]+))?`,
  typeMode: "CREDIT",
};

/**
 * JioPay General Recharge Rule:
 * E.g. "Recharge successful. Rs. 200.00. Transaction ID: BR000CAUBYON"
 */
export const JIOPAY_GENERAL_RECHARGE_RULE: SeedRule = {
  id: "jioPay-general-recharge-v1",
  label: "JioPay General Recharge",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Recharge\\s+successful\\.?\\s*Rs\\.?\\s*(?<amount>${AMT})\\.?\\s*(?:Transaction\\s+ID\\s*:\\s*(?<ref>[A-Z0-9]+))?`,
  typeMode: "CREDIT",
  merchantConst: "Recharge",
};

/**
 * JioPay Merchant Payment:
 * E.g. "Payment successful to Swiggy. Rs. 150.00. Transaction ID: BR000CAUBYON"
 */
export const JIOPAY_MERCHANT_PAYMENT_RULE: SeedRule = {
  id: "jioPay-merchant-payment-v1",
  label: "JioPay Merchant Payment",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Payment\\s+successful\\s+to\\s+(?<merchant>[^.\\n]+?)(?:\\s+(?:of|for))?[.,]?\\s*Rs\\.?\\s*(?<amount>${AMT})\\.?\\s*(?:Transaction\\s+ID\\s*:\\s*(?<ref>[A-Z0-9]+))?`,
  typeMode: "CREDIT",
};

/**
 * JioPay Bill Payment:
 * E.g. "Payment of Rs. 1,200.00 has been received for electricity bill payment. Transaction ID: BR000CAUBYON"
 */
export const JIOPAY_BILL_PAYMENT_RULE: SeedRule = {
  id: "jioPay-bill-payment-v1",
  label: "JioPay Bill Payment",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Payment\\s+of\\s+Rs\\.?\\s*(?<amount>${AMT})\\s+has\\s+been\\s+received\\s+for\\s+(?<merchant>[A-Za-z ]+?)\\s+bill\\s+payment\\.?\\s*(?:Transaction\\s+ID\\s*:\\s*(?<ref>[A-Z0-9]+))?`,
  typeMode: "DEBIT",
};

export const JIOPAY_BANK_RULES: SeedRule[] = [
  JIOPAY_RECHARGE_RULE,
  JIOPAY_SPECIFIC_RECHARGE_RULE,
  JIOPAY_GENERAL_RECHARGE_RULE,
  JIOPAY_MERCHANT_PAYMENT_RULE,
  JIOPAY_BILL_PAYMENT_RULE,
];

export async function seedjioPayBank(db: SQLiteDatabase): Promise<void> {
  const done = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM app_kv WHERE key = ?",
    [FLAG]
  );
  if (done) return;

  for (const pattern of SENDER_PATTERNS) {
    await db.runAsync(
      "INSERT OR IGNORE INTO sender_allowlist (id, pattern, label, enabled) VALUES (?, ?, ?, 1)",
      [newId(), pattern, "JioPay"]
    );
  }

  let priority = 100;
  for (const r of JIOPAY_BANK_RULES) {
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

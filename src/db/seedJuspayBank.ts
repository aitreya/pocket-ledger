import type { SQLiteDatabase } from "expo-sqlite";
import { newId } from "@/lib/id";
import type { SeedRule } from "./seedParsingRules";

/**
 * One-shot flag so this also retrofits installs whose
 * sender_allowlist/parsing_rules tables are already non-empty.
 */
const FLAG = "seed:juspayBank:done";

const AMT = "[\\d,]+(?:\\.\\d+)?";

/**
 * Senders from JuspayParser.kt:
 * normalizedSender.contains("JUSPAY") || normalizedSender.contains("APAY") || normalizedSender == "AMAZON PAY"
 */
const SENDER_PATTERNS = ["*JUSPAY*", "*APAY*", "AMAZON PAY"];
const SENDER_PATTERN = SENDER_PATTERNS.join("|");

export const JUSPAY_WALLET_DEBIT_RULE: SeedRule = {
  id: "juspay-wallet-debit-v1",
  label: "Juspay/Amazon Pay Wallet debit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `debited\\s+for\\s+INR\\s+(?<amount>${AMT})\\s+successful\\s+at\\s+(?<merchant>.+?)(?:\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{4}))?\\.\\s+Updated\\s+Balance.+?\\.\\s+(?:Transaction\\s+Reference\\s+Number\\s+is|Reference\\s+(?:Number|No)[:\\s]+)\\s*(?<ref>\\d{12})`,
  typeMode: "DEBIT",
  dateFormats: ["dd-MM-yyyy"],
};

export const JUSPAY_WALLET_PAYMENT_RULE: SeedRule = {
  id: "juspay-wallet-payment-v1",
  label: "Juspay/Amazon Pay Wallet payment",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Payment\\s+of\\s+Rs\\.?\\s*(?<amount>${AMT})\\s+using\\s+Apay\\s+Balance\\s+successful\\s+at\\s+(?<merchant>.+?)(?:\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{4}))?\\.\\s+(?:Transaction\\s+Reference\\s+Number\\s+is|Reference\\s+(?:Number|No)[:\\s]+)\\s*(?<ref>\\d{12})`,
  typeMode: "DEBIT",
  dateFormats: ["dd-MM-yyyy"],
};

export const JUSPAY_WALLET_CREDIT_RULE: SeedRule = {
  id: "juspay-wallet-credit-v1",
  label: "Juspay/Amazon Pay Wallet credit/refund",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `(?:Rs\\.?|INR)\\s*(?<amount>${AMT})\\s+(?:credited|refunded|received)\\s+(?:to|in|for)\\s+your\\s+Apay\\s+Wallet(?:\\s+from\\s+(?<merchant>.+?))?(?:\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{4}))?\\.\\s+(?:Transaction\\s+Reference\\s+Number\\s+is|Reference\\s+(?:Number|No)[:\\s]+)\\s*(?<ref>\\d{12})`,
  typeMode: "CREDIT",
  merchantConst: "AMAZON PAY",
  dateFormats: ["dd-MM-yyyy"],
};

export const JUSPAY_BANK_RULES: SeedRule[] = [
  JUSPAY_WALLET_DEBIT_RULE,
  JUSPAY_WALLET_PAYMENT_RULE,
  JUSPAY_WALLET_CREDIT_RULE,
];

export async function seedJuspayBank(db: SQLiteDatabase): Promise<void> {
  const done = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM app_kv WHERE key = ?",
    [FLAG]
  );
  if (done) return;

  for (const pattern of SENDER_PATTERNS) {
    await db.runAsync(
      "INSERT OR IGNORE INTO sender_allowlist (id, pattern, label, enabled) VALUES (?, ?, ?, 1)",
      [newId(), pattern, "Amazon Pay (Juspay)"]
    );
  }

  let priority = 100;
  for (const r of JUSPAY_BANK_RULES) {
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

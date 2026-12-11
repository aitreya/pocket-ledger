import type { SQLiteDatabase } from "expo-sqlite";
import { newId } from "@/lib/id";
import type { SeedRule } from "./seedParsingRules";

/**
 * One-shot flag so this also retrofits installs whose
 * sender_allowlist/parsing_rules tables are already non-empty.
 */
const FLAG = "seed:lazyPayBank:done";

const AMT = "[\\d,]+(?:\\.\\d+)?";

const SENDER_PATTERNS = ["*LZYPAY*", "*LAZYPAY*"];
const SENDER_PATTERN = SENDER_PATTERNS.join("|");

export const LAZYPAY_MERCHANT_SPEND_RULE: SeedRule = {
  id: "lazypay-merchant-spend-v1",
  label: "LazyPay merchant spend",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `payment\\s+of\\s+Rs\\.?\\s*(?<amount>${AMT})(?:\\s+for\\s+txn\\s+(?<ref>[A-Z0-9]+))?\\s+on\\s+(?<merchant>[^.]+?)\\s+was\\s+successful`,
  typeMode: "DEBIT",
};

export const LAZYPAY_STATEMENT_REPAYMENT_RULE: SeedRule = {
  id: "lazypay-statement-repayment-v1",
  label: "LazyPay statement repayment",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `payment\\s+of\\s+Rs\\.?\\s*(?<amount>${AMT})(?:\\s+for\\s+txn\\s+(?<ref>[A-Z0-9]+))?\\s+against\\s+your\\s+LazyPay\\s+statement(?:\\s+was\\s+successful)?`,
  typeMode: "CREDIT",
  merchantConst: "LazyPay Repayment",
};

export const LAZYPAY_THANKS_PAYMENT_RULE: SeedRule = {
  id: "lazypay-thanks-payment-v1",
  label: "LazyPay thanks payment",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `thanks\\s+for\\s+your\\s+payment\\s+of\\s+Rs\\.?\\s*(?<amount>${AMT})(?:\\s+for\\s+txn\\s+(?<ref>[A-Z0-9]+))?`,
  typeMode: "CREDIT",
  merchantConst: "LazyPay",
};

export const LAZYPAY_BANK_RULES: SeedRule[] = [
  LAZYPAY_MERCHANT_SPEND_RULE,
  LAZYPAY_STATEMENT_REPAYMENT_RULE,
  LAZYPAY_THANKS_PAYMENT_RULE,
];

export async function seedlazyPayBank(db: SQLiteDatabase): Promise<void> {
  const done = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM app_kv WHERE key = ?",
    [FLAG]
  );
  if (done) return;

  for (const pattern of SENDER_PATTERNS) {
    await db.runAsync(
      "INSERT OR IGNORE INTO sender_allowlist (id, pattern, label, enabled) VALUES (?, ?, ?, 1)",
      [newId(), pattern, "LazyPay"]
    );
  }

  let priority = 100;
  for (const r of LAZYPAY_BANK_RULES) {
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

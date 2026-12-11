import type { SQLiteDatabase } from "expo-sqlite";
import { newId } from "@/lib/id";
import type { SeedRule } from "./seedParsingRules";

/**
 * One-shot flag (see seedYesBankRcs) so this also retrofits installs whose
 * sender_allowlist/parsing_rules tables are already non-empty.
 */
const FLAG = "seed:indianBank:done";

const AMT = "[\\d,]+(?:\\.\\d+)?";

/**
 * Indian Bank's Kotlin `canHandle()` accepts senders containing "INDIAN BANK",
 * "INDIANBANK", "INDIANBK", DLT headers matching `^[A-Z]{2}-INDBNK-[S/T/P/G]$`,
 * legacy `^[A-Z]{2}-INDBNK$`, and direct IDs `INDBNK` or `INDIAN`.
 * These match wildcard globs `*INDBNK*` and `*INDIAN*`.
 */
const SENDER_PATTERNS = ["*INDBNK*", "*INDIAN*"];
const SENDER_PATTERN = SENDER_PATTERNS.join("|");

export const INDIAN_UPI_PAYMENT_RULE: SeedRule = {
  id: "indian-upi-payment-v1",
  label: "Indian Bank UPI payment",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `UPI\\s+payment\\s+of\\s+Rs\\.?\\s*(?<amount>${AMT})\\s+from\\s+A\\/c\\s+(?<last4>[*Xx\\d]+)\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2,4})\\s+to\\s+(?<merchant>[^.\\n]+?)(?:[.,]?\\s*UPI:\\s*|[.,]?\\s*UPI\\s+Ref\\s+no\\s*|[.,]?\\s*Ref\\s+No?\\.?\\s*|[.,]?\\s*Transaction\\s+ID:?\\s*|[.,]?\\s*Ref\\s+)(?<ref>\\w+)`,
  typeMode: "DEBIT",
  dateFormats: ["dd-MM-yy", "dd-MM-yyyy"],
};

export const INDIAN_DEBIT_RULE: SeedRule = {
  id: "indian-debit-v1",
  label: "Indian Bank debit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `A\\/c\\s+(?<last4>[*Xx\\d]+)\\s+(?:has\\s+been\\s+)?debited\\s+(?:for\\s+)?Rs\\.?\\s*(?<amount>${AMT})\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2,4})\\s+to\\s+(?<merchant>[^.\\n]+?)(?:[.,]?\\s*UPI:\\s*|[.,]?\\s*UPI\\s+Ref\\s+no\\s*|[.,]?\\s*Ref\\s+No?\\.?\\s*|[.,]?\\s*Transaction\\s+ID:?\\s*|[.,]?\\s*Ref\\s+)(?<ref>\\w+)`,
  typeMode: "DEBIT",
  dateFormats: ["dd-MM-yy", "dd-MM-yyyy"],
};

export const INDIAN_CREDIT_V1_RULE: SeedRule = {
  id: "indian-credit-v1",
  label: "Indian Bank credit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `A\\/c\\s+(?<last4>[*Xx\\d]+)\\s+credited\\s+Rs\\.?\\s*(?<amount>${AMT})\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2,4})\\s+from\\s+(?<merchant>[^.\\n]+?)(?:[.,]?\\s*UPI:\\s*|[.,]?\\s*UPI\\s+Ref\\s+no\\s*|[.,]?\\s*Ref\\s+No?\\.?\\s*|[.,]?\\s*Transaction\\s+ID:?\\s*|[.,]?\\s*Ref\\s+)(?<ref>\\w+)`,
  typeMode: "CREDIT",
  dateFormats: ["dd-MM-yy", "dd-MM-yyyy"],
};

export const INDIAN_CREDIT_V2_RULE: SeedRule = {
  id: "indian-credit-v2",
  label: "Indian Bank credit (amount leading)",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Rs\\.?\\s*(?<amount>${AMT})\\s+credited\\s+to\\s+(?:your\\s+)?A\\/c\\s+(?<last4>[*Xx\\d]+)\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2,4})\\s+from\\s+(?<merchant>[^.\\n]+?)(?:[.,]?\\s*UPI:\\s*|[.,]?\\s*UPI\\s+Ref\\s+no\\s*|[.,]?\\s*Ref\\s+No?\\.?\\s*|[.,]?\\s*Transaction\\s+ID:?\\s*|[.,]?\\s*Ref\\s+)(?<ref>\\w+)`,
  typeMode: "CREDIT",
  dateFormats: ["dd-MM-yy", "dd-MM-yyyy"],
};

export const INDIAN_ATM_WITHDRAWAL_RULE: SeedRule = {
  id: "indian-atm-withdrawal-v1",
  label: "Indian Bank ATM withdrawal",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Rs\\.?\\s*(?<amount>${AMT})\\s+withdrawn\\s+(?:from|using)\\s+A\\/c\\s+(?<last4>[*Xx\\d]+)\\s+(?:through|at|via)\\s+ATM\\s+(?:at\\s+(?<merchant>[^.\\n]+?)\\s+)?on\\s+(?<date>\\d{2}-\\d{2}-\\d{2,4})`,
  typeMode: "DEBIT",
  merchantConst: "ATM Withdrawal",
  dateFormats: ["dd-MM-yy", "dd-MM-yyyy"],
};

export const INDIAN_BANK_RULES: SeedRule[] = [
  INDIAN_UPI_PAYMENT_RULE,
  INDIAN_DEBIT_RULE,
  INDIAN_CREDIT_V1_RULE,
  INDIAN_CREDIT_V2_RULE,
  INDIAN_ATM_WITHDRAWAL_RULE,
];

export async function seedIndianBank(db: SQLiteDatabase): Promise<void> {
  const done = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM app_kv WHERE key = ?",
    [FLAG]
  );
  if (done) return;

  for (const pattern of SENDER_PATTERNS) {
    await db.runAsync(
      "INSERT OR IGNORE INTO sender_allowlist (id, pattern, label, enabled) VALUES (?, ?, ?, 1)",
      [newId(), pattern, "Indian Bank"]
    );
  }

  let priority = 100;
  for (const r of INDIAN_BANK_RULES) {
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

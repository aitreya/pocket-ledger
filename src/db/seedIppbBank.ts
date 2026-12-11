import type { SQLiteDatabase } from "expo-sqlite";
import { newId } from "@/lib/id";
import type { SeedRule } from "./seedParsingRules";

/**
 * One-shot flag so this also retrofits installs whose
 * sender_allowlist/parsing_rules tables are already non-empty.
 */
const FLAG = "seed:ippbBank:done";

const AMT = "[\\d,]+(?:\\.\\d+)?";

const SENDER_PATTERN = "*IPBMSG*";

export const IPPB_UPI_DEBIT_RULE: SeedRule = {
  id: "ippb-upi-debit-v1",
  label: "IPPB UPI debit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `A\\/c\\s+(?<last4>[Xx*\\d]+)\\s+(?:is\\s+)?debited\\s+(?:Rs\\.?|INR)\\s*(?<amount>${AMT})\\s+for\\s+UPI\\s+to\\s+(?<merchant>[^\\s@]+)(?:@[^\\s@]+)?(?:\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2,4}))?\\s*Ref\\s*(?<ref>\\d+)`,
  typeMode: "DEBIT",
  dateFormats: ["dd-MM-yy", "dd-MM-yyyy"],
};

export const IPPB_UPI_DEBIT_FALLBACK_RULE: SeedRule = {
  id: "ippb-upi-debit-fallback-v1",
  label: "IPPB UPI debit fallback",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `A\\/c\\s+(?<last4>[Xx*\\d]+)\\s+(?:is\\s+)?debited\\s+(?:Rs\\.?|INR)\\s*(?<amount>${AMT})\\s+for\\s+UPI(?:\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2,4}))?\\s*Ref\\s*(?<ref>\\d+)`,
  typeMode: "DEBIT",
  merchantConst: "UPI Payment",
  dateFormats: ["dd-MM-yy", "dd-MM-yyyy"],
};

export const IPPB_UPI_CREDIT_RULE: SeedRule = {
  id: "ippb-upi-credit-v1",
  label: "IPPB UPI credit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `received\\s+a\\s+payment\\s+of\\s+(?:Rs\\.?|INR)\\s*(?<amount>${AMT})\\s+in\\s+a\\/c\\s+(?<last4>[Xx*\\d]+)\\s+from\\s+(?<merchant>.+?)\\s+thru\\s+IPPB(?:\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2,4}))?\\.?\\s*Info:\\s*UPI\\/[^/]+\\/(?<ref>\\d+)`,
  typeMode: "CREDIT",
  dateFormats: ["dd-MM-yy", "dd-MM-yyyy"],
};

export const IPPB_GENERAL_CREDIT_RULE: SeedRule = {
  id: "ippb-general-credit-v1",
  label: "IPPB general credit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `A\\/c\\s+(?<last4>[Xx*\\d]+)\\s+(?:is\\s+|has\\s+been\\s+)?credited\\s+(?:with\\s+)?(?:Rs\\.?|INR)\\s*(?<amount>${AMT})(?:\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2,4}))?\\.?\\s*Info:\\s*UPI\\/[^/]+\\/(?<ref>\\d+)`,
  typeMode: "CREDIT",
  merchantConst: "UPI Credit",
  dateFormats: ["dd-MM-yy", "dd-MM-yyyy"],
};

export const IPPB_BANK_RULES: SeedRule[] = [
  IPPB_UPI_DEBIT_RULE,
  IPPB_UPI_DEBIT_FALLBACK_RULE,
  IPPB_UPI_CREDIT_RULE,
  IPPB_GENERAL_CREDIT_RULE,
];

export async function seedIppbBank(db: SQLiteDatabase): Promise<void> {
  const done = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM app_kv WHERE key = ?",
    [FLAG]
  );
  if (done) return;

  await db.runAsync(
    "INSERT OR IGNORE INTO sender_allowlist (id, pattern, label, enabled) VALUES (?, ?, ?, 1)",
    [newId(), SENDER_PATTERN, "India Post Payments Bank"]
  );

  let priority = 100;
  for (const r of IPPB_BANK_RULES) {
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

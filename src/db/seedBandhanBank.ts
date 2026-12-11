import type { SQLiteDatabase } from "expo-sqlite";
import { newId } from "@/lib/id";
import type { SeedRule } from "./seedParsingRules";

/**
 * One-shot flag so this also retrofits installs whose
 * sender_allowlist/parsing_rules tables are already non-empty.
 */
const FLAG = "seed:bandhanBank:done";

const AMT = "[\\d,]+(?:\\.\\d+)?";

/**
 * Bandhan Bank's Kotlin `canHandle()` accepts:
 * 1. Any sender containing "BANDHAN"
 * 2. Senders matching DLT patterns XY-BDNSMS(-S) or XY-BANDHN(-S)
 */
const SENDER_PATTERNS = ["*BANDHAN*", "*BDNSMS*", "*BANDHN*"];
const SENDER_PATTERN = SENDER_PATTERNS.join("|");

export const BANDHAN_UPI_DEBIT_RULE: SeedRule = {
  id: "bandhan-upi-debit-v1",
  label: "Bandhan Bank UPI debit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `INR\\s+(?<amount>${AMT})\\s+debited from A\\/c\\s+(?<last4>[Xx*\\d]+)\\s+towards\\s+UPI\\/[A-Z]{2}\\/(?<ref>[A-Z0-9]+)\\/(?<merchant>[^/\\n]+?)(?:\\/u)?\\s+on\\s+(?<date>\\d{2}-[A-Za-z]{3}-\\d{4})`,
  typeMode: "DEBIT",
  dateFormats: ["dd-MMM-yyyy"],
};

export const BANDHAN_UPI_CREDIT_RULE: SeedRule = {
  id: "bandhan-upi-credit-v1",
  label: "Bandhan Bank UPI credit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `INR\\s+(?<amount>${AMT})\\s+deposited to A\\/c\\s+(?<last4>[Xx*\\d]+)\\s+towards\\s+UPI\\/[A-Z]{2}\\/(?<ref>[A-Z0-9]+)\\/(?<merchant>[^/\\n]+?)(?:\\/u)?\\s+on\\s+(?<date>\\d{2}-[A-Za-z]{3}-\\d{4})`,
  typeMode: "CREDIT",
  dateFormats: ["dd-MMM-yyyy"],
};

export const BANDHAN_CREDIT_RULE: SeedRule = {
  id: "bandhan-credit-v1",
  label: "Bandhan Bank credit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Dear Customer, your account\\s+(?<last4>[Xx*\\d]+)\\s+is credited with INR\\s+(?<amount>${AMT})\\s+on\\s+(?<date>\\d{2}-[A-Za-z]{3}-\\d{4})\\s+towards\\s+(?<merchant>[^.]+?)[.]?\\s*Bandhan Bank`,
  typeMode: "CREDIT",
  dateFormats: ["dd-MMM-yyyy"],
};

export const BANDHAN_DEBIT_RULE: SeedRule = {
  id: "bandhan-debit-v1",
  label: "Bandhan Bank debit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Dear Customer, your account\\s+(?<last4>[Xx*\\d]+)\\s+is debited with INR\\s+(?<amount>${AMT})\\s+on\\s+(?<date>\\d{2}-[A-Za-z]{3}-\\d{4})\\s+towards\\s+(?<merchant>[^.]+?)[.]?\\s*Bandhan Bank`,
  typeMode: "DEBIT",
  dateFormats: ["dd-MMM-yyyy"],
};

export const BANDHAN_BANK_RULES: SeedRule[] = [
  BANDHAN_UPI_DEBIT_RULE,
  BANDHAN_UPI_CREDIT_RULE,
  BANDHAN_CREDIT_RULE,
  BANDHAN_DEBIT_RULE,
];

export async function seedBandhanBank(db: SQLiteDatabase): Promise<void> {
  const done = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM app_kv WHERE key = ?",
    [FLAG]
  );
  if (done) return;

  for (const pattern of SENDER_PATTERNS) {
    await db.runAsync(
      "INSERT OR IGNORE INTO sender_allowlist (id, pattern, label, enabled) VALUES (?, ?, ?, 1)",
      [newId(), pattern, "Bandhan Bank"]
    );
  }

  let priority = 100;
  for (const r of BANDHAN_BANK_RULES) {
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

import type { SQLiteDatabase } from "expo-sqlite";
import { newId } from "@/lib/id";
import type { SeedRule } from "./seedParsingRules";

/**
 * One-shot flag so this also retrofits installs whose
 * sender_allowlist/parsing_rules tables are already non-empty.
 */
const FLAG = "seed:ucoBank:done";

const AMT = "[\\d,]+(?:\\.\\d+)?";

const SENDER_PATTERNS = ["*UCOBNK*", "*UCOBANK*"];
const SENDER_PATTERN = SENDER_PATTERNS.join("|");

export const UCO_DEBIT_RULE: SeedRule = {
  id: "uco-debit-v1",
  label: "UCO Bank debit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `(?:A\\/c|Account|Acc)\\s+(?<last4>[Xx*\\d]+)\\s+debited\\s+with\\s+Rs\\.?\\s*(?<amount>${AMT})\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2,4})\\s+by\\s+(?<merchant>[^.]+?)(?:\\.Avl|$)`,
  typeMode: "DEBIT",
  dateFormats: ["dd-MM-yyyy", "dd-MM-yy"],
};

export const UCO_UPI_DEBIT_RULE: SeedRule = {
  id: "uco-upi-debit-v1",
  label: "UCO Bank UPI debit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `(?:A\\/c|Account|Acc)\\s+(?<last4>[Xx*\\d]+)\\s+debited\\s+with\\s+Rs\\.?\\s*(?<amount>${AMT})\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2,4})\\s+by\\s+UCO-UPI`,
  typeMode: "DEBIT",
  merchantConst: "UPI Transfer",
  dateFormats: ["dd-MM-yyyy", "dd-MM-yy"],
};

export const UCO_CREDIT_RULE: SeedRule = {
  id: "uco-credit-v1",
  label: "UCO Bank credit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `(?:A\\/c|Account|Acc)\\s+(?<last4>[Xx*\\d]+)\\s+credited\\s+with\\s+Rs\\.?\\s*(?<amount>${AMT})\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2,4})\\s+by\\s+(?<merchant>[^.]+?)(?:\\.Avl|$)`,
  typeMode: "CREDIT",
  dateFormats: ["dd-MM-yyyy", "dd-MM-yy"],
};

export const UCO_UPI_CREDIT_RULE: SeedRule = {
  id: "uco-upi-credit-v1",
  label: "UCO Bank UPI credit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `(?:A\\/c|Account|Acc)\\s+(?<last4>[Xx*\\d]+)\\s+credited\\s+with\\s+Rs\\.?\\s*(?<amount>${AMT})\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2,4})\\s+by\\s+UCO-UPI`,
  typeMode: "CREDIT",
  merchantConst: "UPI Transfer",
  dateFormats: ["dd-MM-yyyy", "dd-MM-yy"],
};

export const UCO_BANK_RULES: SeedRule[] = [
  UCO_DEBIT_RULE,
  UCO_UPI_DEBIT_RULE,
  UCO_CREDIT_RULE,
  UCO_UPI_CREDIT_RULE,
];

export async function seedUcoBank(db: SQLiteDatabase): Promise<void> {
  const done = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM app_kv WHERE key = ?",
    [FLAG]
  );
  if (done) return;

  for (const pattern of SENDER_PATTERNS) {
    await db.runAsync(
      "INSERT OR IGNORE INTO sender_allowlist (id, pattern, label, enabled) VALUES (?, ?, ?, 1)",
      [newId(), pattern, "UCO Bank"]
    );
  }

  let priority = 100;
  for (const r of UCO_BANK_RULES) {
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

import type { SQLiteDatabase } from "expo-sqlite";
import { newId } from "@/lib/id";
import type { SeedRule } from "./seedParsingRules";

/**
 * One-shot flag so this also retrofits installs whose
 * sender_allowlist/parsing_rules tables are already non-empty.
 */
const FLAG = "seed:canaraBank:done";

const AMT = "[\\d,]+(?:\\.\\d+)?";

const SENDER_PATTERNS = ["*CANBNK*", "*CANARA*"];
const SENDER_PATTERN = SENDER_PATTERNS.join("|");

export const CANARA_UPI_DEBIT_RULE: SeedRule = {
  id: "canara-upi-debit-v1",
  label: "Canara Bank UPI debit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Rs\\.?\\s*(?<amount>${AMT})\\s+paid\\s+thru\\s+(?:A\\/C|account|A\\/c)\\s+(?<last4>[Xx*\\d]+)\\s+on\\s+(?<date>\\d{1,2}-\\d{1,2}-\\d{2,4}\\s+\\d{2}:\\d{2}:\\d{2})\\s+to\\s+(?<merchant>[^,.]+?)(?:,\\s*UPI|\\.|-Canara)(?:\\s*(?:UPI\\s+)?Ref\\s+(?<ref>\\d+))?`,
  typeMode: "DEBIT",
  dateFormats: ["d-M-yy HH:mm:ss", "dd-MM-yy HH:mm:ss", "d-M-yyyy HH:mm:ss", "dd-MM-yyyy HH:mm:ss"],
};

export const CANARA_DEBIT_RULE: SeedRule = {
  id: "canara-debit-v1",
  label: "Canara Bank debit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `INR\\s+(?<amount>${AMT})\\s+has\\s+been\\s+DEBITED\\s+(?:from\\s+)?(?:A\\/C|account|A\\/c)\\s+(?<last4>[Xx*\\d]+)(?:\\s+on\\s+(?<date>\\d{1,2}-\\d{1,2}-\\d{2,4}(?:\\s+\\d{2}:\\d{2}:\\d{2})?))?`,
  typeMode: "DEBIT",
  merchantConst: "Canara Bank Debit",
  dateFormats: [
    "d-M-yy HH:mm:ss",
    "dd-MM-yy HH:mm:ss",
    "d-M-yyyy HH:mm:ss",
    "dd-MM-yyyy HH:mm:ss",
    "d-M-yy",
    "dd-MM-yy",
    "d-M-yyyy",
    "dd-MM-yyyy",
  ],
};

export const CANARA_CREDIT_WITH_SENDER_RULE: SeedRule = {
  id: "canara-credit-with-sender-v1",
  label: "Canara Bank credit with sender",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `INR\\s+(?<amount>${AMT})\\s+has\\s+been\\s+CREDITED\\s+to\\s+(?:A\\/C|account|A\\/c)\\s+(?<last4>[Xx*\\d]+)(?:\\s+on\\s+(?<date>\\d{1,2}-\\d{1,2}-\\d{2,4}(?:\\s+\\d{2}:\\d{2}:\\d{2})?))?\\s+by\\s+Sender\\s+(?<merchant>[^,.]+?)(?:,\\s*IFSC|,\\s*Sender\\s+A\\/c|\\s*$)`,
  typeMode: "CREDIT",
  dateFormats: [
    "d-M-yy HH:mm:ss",
    "dd-MM-yy HH:mm:ss",
    "d-M-yyyy HH:mm:ss",
    "dd-MM-yyyy HH:mm:ss",
    "d-M-yy",
    "dd-MM-yy",
    "d-M-yyyy",
    "dd-MM-yyyy",
  ],
};

export const CANARA_CREDIT_RULE: SeedRule = {
  id: "canara-credit-v1",
  label: "Canara Bank credit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `INR\\s+(?<amount>${AMT})\\s+has\\s+been\\s+CREDITED\\s+to\\s+(?:A\\/C|account|A\\/c)\\s+(?<last4>[Xx*\\d]+)(?:\\s+on\\s+(?<date>\\d{1,2}-\\d{1,2}-\\d{2,4}(?:\\s+\\d{2}:\\d{2}:\\d{2})?))?`,
  typeMode: "CREDIT",
  merchantConst: "Canara Bank Credit",
  dateFormats: [
    "d-M-yy HH:mm:ss",
    "dd-MM-yy HH:mm:ss",
    "d-M-yyyy HH:mm:ss",
    "dd-MM-yyyy HH:mm:ss",
    "d-M-yy",
    "dd-MM-yy",
    "d-M-yyyy",
    "dd-MM-yyyy",
  ],
};

export const CANARA_BANK_RULES: SeedRule[] = [
  CANARA_UPI_DEBIT_RULE,
  CANARA_DEBIT_RULE,
  CANARA_CREDIT_WITH_SENDER_RULE,
  CANARA_CREDIT_RULE,
];

export async function seedCanaraBank(db: SQLiteDatabase): Promise<void> {
  const done = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM app_kv WHERE key = ?",
    [FLAG]
  );
  if (done) return;

  for (const pattern of SENDER_PATTERNS) {
    await db.runAsync(
      "INSERT OR IGNORE INTO sender_allowlist (id, pattern, label, enabled) VALUES (?, ?, ?, 1)",
      [newId(), pattern, "Canara Bank"]
    );
  }

  let priority = 100;
  for (const r of CANARA_BANK_RULES) {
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

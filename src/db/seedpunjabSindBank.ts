import type { SQLiteDatabase } from "expo-sqlite";
import { newId } from "@/lib/id";
import type { SeedRule } from "./seedParsingRules";

/**
 * One-shot flag so this also retrofits installs whose
 * sender_allowlist/parsing_rules tables are already non-empty.
 */
const FLAG = "seed:punjabSindBank:done";

const AMT = "[\\d,]+(?:\\.\\d+)?";

const SENDER_PATTERNS = ["*PSBANK*", "*PUNJAB&SIND*", "*PUNJAB & SIND*"];
const SENDER_PATTERN = SENDER_PATTERNS.join("|");

export const PUNJAB_SIND_UPI_DEBIT_RULE: SeedRule = {
  id: "punjabsind-upi-debit-v1",
  label: "Punjab and Sind Bank UPI debit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `A\\/[Cc]\\s+No\\s+\\*+(?<last4>\\d{2,})\\s+Debited\\s+with\\s+Rs\\.?\\s*(?<amount>${AMT})--UPI\\/(?:CR|DR)\\/(?<ref>\\d+)\\/(?<merchant>[^\\/]+)\\/[^\\(]*?\\(CLR\\s+BAL\\s+[\\d,]+(?:\\.\\d{2})?\\s*(?:CR|DR)?\\)\\((?<date>\\d{2}-\\d{2}-\\d{4}\\s+\\d{2}:\\d{2}:\\d{2})\\)-Punjab\\s*&?\\s*Sind\\s*Bank`,
  typeMode: "DEBIT",
  dateFormats: ["dd-MM-yyyy HH:mm:ss"],
};

export const PUNJAB_SIND_UPI_CREDIT_RULE: SeedRule = {
  id: "punjabsind-upi-credit-v1",
  label: "Punjab and Sind Bank UPI credit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `A\\/[Cc]\\s+No\\s+\\*+(?<last4>\\d{2,})\\s+Credited\\s+with\\s+Rs\\.?\\s*(?<amount>${AMT})--UPI\\/(?:CR|DR)\\/(?<ref>\\d+)\\/(?<merchant>[^\\/]+)\\/[^\\(]*?\\(CLR\\s+BAL\\s+[\\d,]+(?:\\.\\d{2})?\\s*(?:CR|DR)?\\)\\((?<date>\\d{2}-\\d{2}-\\d{4}\\s+\\d{2}:\\d{2}:\\d{2})\\)-Punjab\\s*&?\\s*Sind\\s*Bank`,
  typeMode: "CREDIT",
  dateFormats: ["dd-MM-yyyy HH:mm:ss"],
};

export const PUNJAB_SIND_NEFT_DEBIT_RULE: SeedRule = {
  id: "punjabsind-neft-debit-v1",
  label: "Punjab and Sind Bank NEFT debit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `A\\/[Cc]\\s+No\\s+\\*+(?<last4>\\d{2,})\\s+Debited\\s+with\\s+Rs\\.?\\s*(?<amount>${AMT})--NEFT\\/(?<ref>[A-Z0-9]+)\\/(?<merchant>[^\\(]+?)\\s*\\(CLR\\s+BAL\\s+[\\d,]+(?:\\.\\d{2})?\\s*(?:CR|DR)?\\)\\((?<date>\\d{2}-\\d{2}-\\d{4}\\s+\\d{2}:\\d{2}:\\d{2})\\)-Punjab\\s*&?\\s*Sind\\s*Bank`,
  typeMode: "DEBIT",
  dateFormats: ["dd-MM-yyyy HH:mm:ss"],
};

export const PUNJAB_SIND_NEFT_CREDIT_RULE: SeedRule = {
  id: "punjabsind-neft-credit-v1",
  label: "Punjab and Sind Bank NEFT credit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `A\\/[Cc]\\s+No\\s+\\*+(?<last4>\\d{2,})\\s+Credited\\s+with\\s+Rs\\.?\\s*(?<amount>${AMT})--NEFT\\/(?<ref>[A-Z0-9]+)\\/(?<merchant>[^\\(]+?)\\s*\\(CLR\\s+BAL\\s+[\\d,]+(?:\\.\\d{2})?\\s*(?:CR|DR)?\\)\\((?<date>\\d{2}-\\d{2}-\\d{4}\\s+\\d{2}:\\d{2}:\\d{2})\\)-Punjab\\s*&?\\s*Sind\\s*Bank`,
  typeMode: "CREDIT",
  dateFormats: ["dd-MM-yyyy HH:mm:ss"],
};

export const PUNJAB_SIND_CHEQUE_DEBIT_RULE: SeedRule = {
  id: "punjabsind-cheque-debit-v1",
  label: "Punjab and Sind Bank Cheque debit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `A\\/[Cc]\\s+No\\s+\\*+(?<last4>\\d{2,})\\s+Debited\\s+with\\s+Rs\\.?\\s*(?<amount>${AMT})--Debit of\\s+(?<ref>\\d+)\\s*\\(CLR\\s+BAL\\s+[\\d,]+(?:\\.\\d{2})?\\s*(?:CR|DR)?\\)\\((?<date>\\d{2}-\\d{2}-\\d{4}\\s+\\d{2}:\\d{2}:\\d{2})\\)-Punjab\\s*&?\\s*Sind\\s*Bank`,
  typeMode: "DEBIT",
  merchantConst: "Cheque Debit",
  dateFormats: ["dd-MM-yyyy HH:mm:ss"],
};

export const PUNJAB_SIND_CHEQUE_CREDIT_RULE: SeedRule = {
  id: "punjabsind-cheque-credit-v1",
  label: "Punjab and Sind Bank Cheque credit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `A\\/[Cc]\\s+No\\s+\\*+(?<last4>\\d{2,})\\s+Credited\\s+with\\s+Rs\\.?\\s*(?<amount>${AMT})--Credit of\\s+(?<ref>\\d+)\\s*\\(CLR\\s+BAL\\s+[\\d,]+(?:\\.\\d{2})?\\s*(?:CR|DR)?\\)\\((?<date>\\d{2}-\\d{2}-\\d{4}\\s+\\d{2}:\\d{2}:\\d{2})\\)-Punjab\\s*&?\\s*Sind\\s*Bank`,
  typeMode: "CREDIT",
  merchantConst: "Cheque Credit",
  dateFormats: ["dd-MM-yyyy HH:mm:ss"],
};

export const PUNJAB_SIND_PSB_DEBIT_RULE: SeedRule = {
  id: "punjabsind-psb-debit-v1",
  label: "Punjab and Sind Bank PSB debit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `A\\/[Cc]\\s+No\\s+\\*+(?<last4>\\d{2,})\\s+Debited\\s+with\\s+Rs\\.?\\s*(?<amount>${AMT})--(?<ref>PSB\\d{10,})\\s*(?<merchant>[^\\(]*?)\\s*\\(CLR\\s+BAL\\s+[\\d,]+(?:\\.\\d{2})?\\s*(?:CR|DR)?\\)\\((?<date>\\d{2}-\\d{2}-\\d{4}\\s+\\d{2}:\\d{2}:\\d{2})\\)-Punjab\\s*&?\\s*Sind\\s*Bank`,
  typeMode: "DEBIT",
  dateFormats: ["dd-MM-yyyy HH:mm:ss"],
};

export const PUNJAB_SIND_PSB_CREDIT_RULE: SeedRule = {
  id: "punjabsind-psb-credit-v1",
  label: "Punjab and Sind Bank PSB credit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `A\\/[Cc]\\s+No\\s+\\*+(?<last4>\\d{2,})\\s+Credited\\s+with\\s+Rs\\.?\\s*(?<amount>${AMT})--(?<ref>PSB\\d{10,})\\s*(?<merchant>[^\\(]*?)\\s*\\(CLR\\s+BAL\\s+[\\d,]+(?:\\.\\d{2})?\\s*(?:CR|DR)?\\)\\((?<date>\\d{2}-\\d{2}-\\d{4}\\s+\\d{2}:\\d{2}:\\d{2})\\)-Punjab\\s*&?\\s*Sind\\s*Bank`,
  typeMode: "CREDIT",
  dateFormats: ["dd-MM-yyyy HH:mm:ss"],
};

export const PUNJAB_SIND_GENERIC_DEBIT_RULE: SeedRule = {
  id: "punjabsind-generic-debit-v1",
  label: "Punjab and Sind Bank generic debit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `A\\/[Cc]\\s+No\\s+\\*+(?<last4>\\d{2,})\\s+Debited\\s+with\\s+Rs\\.?\\s*(?<amount>${AMT})--(?<merchant>[^\\(]+?)\\s*\\(CLR\\s+BAL\\s+[\\d,]+(?:\\.\\d{2})?\\s*(?:CR|DR)?\\)\\((?<date>\\d{2}-\\d{2}-\\d{4}\\s+\\d{2}:\\d{2}:\\d{2})\\)-Punjab\\s*&?\\s*Sind\\s*Bank`,
  typeMode: "DEBIT",
  dateFormats: ["dd-MM-yyyy HH:mm:ss"],
};

export const PUNJAB_SIND_GENERIC_CREDIT_RULE: SeedRule = {
  id: "punjabsind-generic-credit-v1",
  label: "Punjab and Sind Bank generic credit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `A\\/[Cc]\\s+No\\s+\\*+(?<last4>\\d{2,})\\s+Credited\\s+with\\s+Rs\\.?\\s*(?<amount>${AMT})--(?<merchant>[^\\(]+?)\\s*\\(CLR\\s+BAL\\s+[\\d,]+(?:\\.\\d{2})?\\s*(?:CR|DR)?\\)\\((?<date>\\d{2}-\\d{2}-\\d{4}\\s+\\d{2}:\\d{2}:\\d{2})\\)-Punjab\\s*&?\\s*Sind\\s*Bank`,
  typeMode: "CREDIT",
  dateFormats: ["dd-MM-yyyy HH:mm:ss"],
};

export const PUNJAB_SIND_BANK_RULES: SeedRule[] = [
  PUNJAB_SIND_UPI_DEBIT_RULE,
  PUNJAB_SIND_UPI_CREDIT_RULE,
  PUNJAB_SIND_NEFT_DEBIT_RULE,
  PUNJAB_SIND_NEFT_CREDIT_RULE,
  PUNJAB_SIND_CHEQUE_DEBIT_RULE,
  PUNJAB_SIND_CHEQUE_CREDIT_RULE,
  PUNJAB_SIND_PSB_DEBIT_RULE,
  PUNJAB_SIND_PSB_CREDIT_RULE,
  PUNJAB_SIND_GENERIC_DEBIT_RULE,
  PUNJAB_SIND_GENERIC_CREDIT_RULE,
];

export async function seedpunjabSindBank(db: SQLiteDatabase): Promise<void> {
  const done = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM app_kv WHERE key = ?",
    [FLAG]
  );
  if (done) return;

  for (const pattern of SENDER_PATTERNS) {
    await db.runAsync(
      "INSERT OR IGNORE INTO sender_allowlist (id, pattern, label, enabled) VALUES (?, ?, ?, 1)",
      [newId(), pattern, "Punjab and Sind Bank"]
    );
  }

  let priority = 100;
  for (const r of PUNJAB_SIND_BANK_RULES) {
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

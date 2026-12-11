import type { SQLiteDatabase } from "expo-sqlite";
import { newId } from "@/lib/id";
import type { SeedRule } from "./seedParsingRules";

/**
 * One-shot flag so this also retrofits installs whose
 * sender_allowlist/parsing_rules tables are already non-empty.
 */
const FLAG = "seed:jkBank:done";

const AMT = "[\\d,]+(?:\\.\\d+)?";

const SENDER_PATTERNS = ["*JKBANK*", "*JKB*", "*JKBANKL*", "*JKBNK*"];
const SENDER_PATTERN = SENDER_PATTERNS.join("|");

export const JK_UPI_DEBIT_RULE: SeedRule = {
  id: "jk-upi-debit-v1",
  label: "Jammu and Kashmir Bank UPI debit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `(?:Your )?A\\/[Cc](?:\\s+no\\.)?\\s+(?<last4>[X\\d]+)\\s+(?:has been )?debited by\\s+(?:INR|Rs\\.?)\\s*(?<amount>${AMT})\\s+on\\s+(?<date>\\d{1,2}-\\w{3}-\\d{2,4}(?:\\s+at\\s+\\d{2}:\\d{2})?)\\s+to\\s+(?<merchant>[^@\n\s]+?)(?:@\\S+)?\\s+via UPI\\.?\\s*(?:UPI Ref[:\\s]+(?<ref>\\d+))?`,
  typeMode: "DEBIT",
  dateFormats: [
    "dd-MMM-yy' at 'HH:mm",
    "dd-MMM-yyyy' at 'HH:mm",
    "dd-MMM-yy HH:mm",
    "dd-MMM-yyyy HH:mm",
    "dd-MMM-yy",
    "dd-MMM-yyyy",
  ],
};

export const JK_UPI_CREDIT_RULE: SeedRule = {
  id: "jk-upi-credit-v1",
  label: "Jammu and Kashmir Bank UPI credit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `(?:Your )?A\\/[Cc](?:\\s+no\\.)?\\s+(?<last4>[X\\d]+)\\s+(?:has been )?credited by\\s+(?:INR|Rs\\.?)\\s*(?<amount>${AMT})\\s+via UPI from\\s+(?<merchant>[^.\n]+?)\\s+on\\s+(?<date>\\d{1,2}-\\w{3}-\\d{2,4}(?:\\s+at\\s+\\d{2}:\\d{2})?)(?:\\.\\s*UPI Ref[:\\s]+(?<ref>\\d+))?`,
  typeMode: "CREDIT",
  dateFormats: [
    "dd-MMM-yy' at 'HH:mm",
    "dd-MMM-yyyy' at 'HH:mm",
    "dd-MMM-yy HH:mm",
    "dd-MMM-yyyy HH:mm",
    "dd-MMM-yy",
    "dd-MMM-yyyy",
  ],
};

export const JK_DEBIT_RULE: SeedRule = {
  id: "jk-debit-v1",
  label: "Jammu and Kashmir Bank debit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `(?:Your )?A\\/[Cc](?:\\s+no\\.)?\\s+(?<last4>[X\\d]+)\\s+(?:has been )?debited by\\s+(?:INR|Rs\\.?)\\s*(?<amount>${AMT})\\s+on\\s+(?<date>\\d{1,2}-\\w{3}-\\d{2,4}(?:\\s+at\\s+\\d{2}:\\d{2})?)\\s+(?:by|towards)\\s+(?<merchant>[^.\n]+?)(?:\\.\\s*Avl|\\.\\s*Available|\\.\\s*To\\s+dispute|\\.\\s*Ref|$)`,
  typeMode: "DEBIT",
  dateFormats: [
    "dd-MMM-yy' at 'HH:mm",
    "dd-MMM-yyyy' at 'HH:mm",
    "dd-MMM-yy HH:mm",
    "dd-MMM-yyyy HH:mm",
    "dd-MMM-yy",
    "dd-MMM-yyyy",
  ],
};

export const JK_CREDIT_RULE: SeedRule = {
  id: "jk-credit-v1",
  label: "Jammu and Kashmir Bank credit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `(?:Your )?A\\/[Cc](?:\\s+no\\.)?\\s+(?<last4>[X\\d]+)\\s+(?:has been )?credited by\\s+(?:INR|Rs\\.?)\\s*(?<amount>${AMT})\\s+on\\s+(?<date>\\d{1,2}-\\w{3}-\\d{2,4}(?:\\s+at\\s+\\d{2}:\\d{2})?)\\s+(?:by|from)\\s+(?<merchant>[^.\n]+?)(?:\\.\\s*Avl|\\.\\s*Available|\\.\\s*To\\s+dispute|\\.\\s*Ref|$)`,
  typeMode: "CREDIT",
  dateFormats: [
    "dd-MMM-yy' at 'HH:mm",
    "dd-MMM-yyyy' at 'HH:mm",
    "dd-MMM-yy HH:mm",
    "dd-MMM-yyyy HH:mm",
    "dd-MMM-yy",
    "dd-MMM-yyyy",
  ],
};

export const JK_ATM_WITHDRAWAL_RULE: SeedRule = {
  id: "jk-atm-withdrawal-v1",
  label: "Jammu and Kashmir Bank ATM withdrawal",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `(?:Your )?A\\/[Cc](?:\\s+no\\.)?\\s+(?<last4>[X\\d]+)\\s+(?:has been )?debited by\\s+(?:INR|Rs\\.?)\\s*(?<amount>${AMT})\\s+on\\s+(?<date>\\d{1,2}-\\w{3}-\\d{2,4}(?:\\s+at\\s+\\d{2}:\\d{2})?)\\s+for\\s+(?:withdrawn\\s+at\\s+ATM|withdrawn\\s+from\\s+ATM|ATM\\s+withdrawal|ATM\\s+Recovery\\s+Charge)`,
  typeMode: "DEBIT",
  merchantConst: "ATM",
  dateFormats: [
    "dd-MMM-yy' at 'HH:mm",
    "dd-MMM-yyyy' at 'HH:mm",
    "dd-MMM-yy HH:mm",
    "dd-MMM-yyyy HH:mm",
    "dd-MMM-yy",
    "dd-MMM-yyyy",
  ],
};

export const JK_BANK_RULES: SeedRule[] = [
  JK_UPI_DEBIT_RULE,
  JK_UPI_CREDIT_RULE,
  JK_DEBIT_RULE,
  JK_CREDIT_RULE,
  JK_ATM_WITHDRAWAL_RULE,
];

export async function seedjkBank(db: SQLiteDatabase): Promise<void> {
  const done = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM app_kv WHERE key = ?",
    [FLAG]
  );
  if (done) return;

  for (const pattern of SENDER_PATTERNS) {
    await db.runAsync(
      "INSERT OR IGNORE INTO sender_allowlist (id, pattern, label, enabled) VALUES (?, ?, ?, 1)",
      [newId(), pattern, "Jammu and Kashmir Bank"]
    );
  }

  let priority = 100;
  for (const r of JK_BANK_RULES) {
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

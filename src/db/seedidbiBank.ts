import type { SQLiteDatabase } from "expo-sqlite";
import { newId } from "@/lib/id";
import type { SeedRule } from "./seedParsingRules";

/**
 * One-shot flag so this also retrofits installs whose
 * sender_allowlist/parsing_rules tables are already non-empty.
 */
const FLAG = "seed:idbiBank:done";

const AMT = "[\\d,]+(?:\\.\\d+)?";

const SENDER_PATTERNS = ["*IDBIBK*", "*IDBIBANK*", "*IDBI*"];
const SENDER_PATTERN = SENDER_PATTERNS.join("|");

/**
 * IDBI UPI/Account Debit (debited with):
 * "Your IDBI Bank Acct XX1234 has been successfully debited with Rs 59.00 on 07-07-26 towards BANK CHARGES for. Bal Rs 3694.38"
 */
export const IDBI_DEBIT_WITH_RULE: SeedRule = {
  id: "idbi-debit-with-v1",
  label: "IDBI Bank debit with",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `(?:(?:IDBI\\s+Bank\\s+)?Acct\\s+(?<last4>[Xx*\\d]+)\\s+)?(?:has\\s+been\\s+)?(?:successfully\\s+)?debited\\s+with\\s+Rs\\.?\\s*(?<amount>${AMT})\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2,4})(?:\\s+towards\\s+(?<merchant>[^.\\n]+?)\\s+for)?(?:\\s+(?:RRN|UPI:?)\\s*(?<ref>[A-Za-z0-9]+))?`,
  typeMode: "DEBIT",
  dateFormats: ["dd-MM-yy", "dd-MM-yyyy"],
};

/**
 * IDBI UPI/Account Debit (debited for):
 * "IDBI Bank Acct XX1234 debited for Rs 1040.00 on 07-07-26 towards merchant@upi for UPI:123456789012"
 */
export const IDBI_DEBIT_FOR_RULE: SeedRule = {
  id: "idbi-debit-for-v1",
  label: "IDBI Bank debit for",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `(?:(?:IDBI\\s+Bank\\s+)?Acct\\s+(?<last4>[Xx*\\d]+)\\s+)?debited\\s+for\\s+Rs\\.?\\s*(?<amount>${AMT})\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2,4})(?:\\s+towards\\s+(?<merchant>[^.\\n]+?)\\s+for)?(?:\\s+(?:RRN|UPI:?)\\s*(?<ref>[A-Za-z0-9]+))?`,
  typeMode: "DEBIT",
  dateFormats: ["dd-MM-yy", "dd-MM-yyyy"],
};

/**
 * IDBI Bank Credit:
 * "IDBI Bank Acct XX1234 credited with Rs 5000.00 on 07-07-26; SALARY credited. Bal Rs 15000.00"
 */
export const IDBI_CREDIT_RULE: SeedRule = {
  id: "idbi-credit-v1",
  label: "IDBI Bank credit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `(?:(?:IDBI\\s+Bank\\s+)?Acct\\s+(?<last4>[Xx*\\d]+)\\s+)?(?:has\\s+been\\s+)?credited\\s+with\\s+Rs\\.?\\s*(?<amount>${AMT})\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2,4})(?:;\\s*(?<merchant>[^.\\n]+?)\\s+credited\\.|\\s+towards\\s+(?<merchant>[^.\\n]+?)\\s+for)?(?:\\s+(?:RRN|UPI:?)\\s*(?<ref>[A-Za-z0-9]+))?`,
  typeMode: "CREDIT",
  dateFormats: ["dd-MM-yy", "dd-MM-yyyy"],
};

export const IDBI_BANK_RULES: SeedRule[] = [
  IDBI_DEBIT_WITH_RULE,
  IDBI_DEBIT_FOR_RULE,
  IDBI_CREDIT_RULE,
];

export async function seedidbiBank(db: SQLiteDatabase): Promise<void> {
  const done = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM app_kv WHERE key = ?",
    [FLAG]
  );
  if (done) return;

  for (const pattern of SENDER_PATTERNS) {
    await db.runAsync(
      "INSERT OR IGNORE INTO sender_allowlist (id, pattern, label, enabled) VALUES (?, ?, ?, 1)",
      [newId(), pattern, "IDBI Bank"]
    );
  }

  let priority = 100;
  for (const r of IDBI_BANK_RULES) {
    await db.runAsync(
      `INSERT INTO parsing_rules
         (id, label, sender_pattern, body_pattern, flags, type_mode, merchant_const,
          date_formats, priority, source, enabled, hit_count, created_at)
       VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?, 'SEED', 1, 0, ?)`,
      [
        r.id,
        r.label,
        r.senderPattern,
        r.bodyPattern,
        r.flags ?? "i",
        r.typeMode,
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

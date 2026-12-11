import type { SQLiteDatabase } from "expo-sqlite";
import { newId } from "@/lib/id";
import type { SeedRule } from "./seedParsingRules";

/**
 * One-shot flag so this also retrofits installs whose
 * sender_allowlist/parsing_rules tables are already non-empty.
 */
const FLAG = "seed:dopBank:done";

const AMT = "[\\d,]+(?:\\.\\d+)?";

const SENDER_PATTERNS = ["*DOPBNK*", "*DEPARTMENT OF POST*", "*DOP-*", "*DOP"];
const SENDER_PATTERN = SENDER_PATTERNS.join("|");

export const DOP_DEBIT_ACC_FIRST_RULE: SeedRule = {
  id: "dop-debit-acc-first-v1",
  label: "DOP debit (account first)",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Acc(?:ount)?\\s*(?:No\\.?)?\\s+(?:[Xx*]+)?(?<last4>\\d{4})\\s+.*debited\\s+.*amount\\s+(?:Rs\\.?|INR)?\\s*(?<amount>${AMT})\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2,4})(?:.*?\\[(?<ref>[A-Z0-9]+)\\])?`,
  typeMode: "DEBIT",
  dateFormats: ["dd-MM-yy", "dd-MM-yyyy"],
};

export const DOP_CREDIT_ACC_FIRST_RULE: SeedRule = {
  id: "dop-credit-acc-first-v1",
  label: "DOP credit (account first)",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Acc(?:ount)?\\s*(?:No\\.?)?\\s+(?:[Xx*]+)?(?<last4>\\d{4})\\s+.*credited\\s+.*amount\\s+(?:Rs\\.?|INR)?\\s*(?<amount>${AMT})\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2,4})(?:.*?\\[(?<ref>[A-Z0-9]+)\\])?`,
  typeMode: "CREDIT",
  dateFormats: ["dd-MM-yy", "dd-MM-yyyy"],
};

export const DOP_DEBIT_AMT_FIRST_RULE: SeedRule = {
  id: "dop-debit-amt-first-v1",
  label: "DOP debit (amount first)",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `amount\\s+(?:Rs\\.?|INR)?\\s*(?<amount>${AMT})\\s+debited\\s+.*Acc(?:ount)?\\s*(?:No\\.?)?\\s+(?:[Xx*]+)?(?<last4>\\d{4})\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2,4})(?:.*?\\[(?<ref>[A-Z0-9]+)\\])?`,
  typeMode: "DEBIT",
  dateFormats: ["dd-MM-yy", "dd-MM-yyyy"],
};

export const DOP_CREDIT_AMT_FIRST_RULE: SeedRule = {
  id: "dop-credit-amt-first-v1",
  label: "DOP credit (amount first)",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `amount\\s+(?:Rs\\.?|INR)?\\s*(?<amount>${AMT})\\s+credited\\s+.*Acc(?:ount)?\\s*(?:No\\.?)?\\s+(?:[Xx*]+)?(?<last4>\\d{4})\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2,4})(?:.*?\\[(?<ref>[A-Z0-9]+)\\])?`,
  typeMode: "CREDIT",
  dateFormats: ["dd-MM-yy", "dd-MM-yyyy"],
};

export const DOP_BANK_RULES: SeedRule[] = [
  DOP_DEBIT_ACC_FIRST_RULE,
  DOP_CREDIT_ACC_FIRST_RULE,
  DOP_DEBIT_AMT_FIRST_RULE,
  DOP_CREDIT_AMT_FIRST_RULE,
];

export async function seedDopBank(db: SQLiteDatabase): Promise<void> {
  const done = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM app_kv WHERE key = ?",
    [FLAG]
  );
  if (done) return;

  for (const pattern of SENDER_PATTERNS) {
    await db.runAsync(
      "INSERT OR IGNORE INTO sender_allowlist (id, pattern, label, enabled) VALUES (?, ?, ?, 1)",
      [newId(), pattern, "India Post (DOP)"]
    );
  }

  let priority = 100;
  for (const r of DOP_BANK_RULES) {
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

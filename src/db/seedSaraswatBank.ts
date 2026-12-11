import type { SQLiteDatabase } from "expo-sqlite";
import { newId } from "@/lib/id";
import type { SeedRule } from "./seedParsingRules";

/**
 * One-shot flag (see seedYesBankRcs) so this also retrofits installs whose
 * sender_allowlist/parsing_rules tables are already non-empty.
 */
const FLAG = "seed:saraswatBank:done";

const AMT = "[\\d,]+(?:\\.\\d+)?";

/**
 * Saraswat Co-operative Bank's Kotlin `canHandle()` accepts senders matching
 * SARBNK, SARASWAT, SARASWATBANK, and anchored patterns like XX-SARBNK-S/T.
 * Globs *SARBNK* and *SARASWAT* cover all of these.
 */
const SENDER_PATTERNS = ["*SARBNK*", "*SARASWAT*"];
const SENDER_PATTERN = SENDER_PATTERNS.join("|");

/**
 * Rule for transactions that specify a payee/merchant using the "towards" keyword.
 * E.g., "Your A/c no. 013460 is credited with INR 115.50 on 13-10-2025 towards ACH Credit:GUJARAT GAS LIMITED. Current Bal is INR 941.23 CR  - Saraswat Bank"
 */
export const SARASWAT_TOWARDS_RULE: SeedRule = {
  id: "saraswat-towards-v1",
  label: "Saraswat Bank transaction with payee",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `(?:Dear Customer,\\s+)?Your\\s+(?:A\\/c\\s+no\\.|account\\s+no\\.\\s+ending\\s+with|A\\/c)\\s+(?:ending\\s+with\\s+)?(?<last4>[\\d*xX]+)\\s+(?:is\\s+)?(?:credited|debited)\\s+with\\s+(?:INR|Rs\\.?)\\s*(?<amount>${AMT})\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{4})\\s+towards\\s+(?:ACH\\s+(?:Credit|Debit):\\s*)?(?<merchant>.+?)(?:\\.\\s+Current|\\s+Current|$)`,
  typeMode: "AUTO",
  dateFormats: ["dd-MM-yyyy"],
};

/**
 * Specific rules for common transaction purposes mapped to friendly names.
 * Kotlin parser translates "S.I" or "SI" to "Standing Instruction".
 */
export const SARASWAT_PURPOSE_SI_RULE: SeedRule = {
  id: "saraswat-purpose-si-v1",
  label: "Saraswat Bank Standing Instruction",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `(?:Dear Customer,\\s+)?Your\\s+(?:A\\/c\\s+no\\.|account\\s+no\\.\\s+ending\\s+with|A\\/c)\\s+(?:ending\\s+with\\s+)?(?<last4>[\\d*xX]+)\\s+(?:is\\s+)?(?:credited|debited)\\s+with\\s+(?:INR|Rs\\.?)\\s*(?<amount>${AMT})\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{4})\\s+for\\s+S\\.?I\\.?(?:\\.\\s+Current|\\s+Current|$)`,
  typeMode: "AUTO",
  merchantConst: "Standing Instruction",
  dateFormats: ["dd-MM-yyyy"],
};

/**
 * NEFT transaction rule.
 */
export const SARASWAT_PURPOSE_NEFT_RULE: SeedRule = {
  id: "saraswat-purpose-neft-v1",
  label: "Saraswat Bank NEFT",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `(?:Dear Customer,\\s+)?Your\\s+(?:A\\/c\\s+no\\.|account\\s+no\\.\\s+ending\\s+with|A\\/c)\\s+(?:ending\\s+with\\s+)?(?<last4>[\\d*xX]+)\\s+(?:is\\s+)?(?:credited|debited)\\s+with\\s+(?:INR|Rs\\.?)\\s*(?<amount>${AMT})\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{4})\\s+for\\s+NEFT(?:\\.\\s+Current|\\s+Current|$)`,
  typeMode: "AUTO",
  merchantConst: "NEFT Transfer",
  dateFormats: ["dd-MM-yyyy"],
};

/**
 * RTGS transaction rule.
 */
export const SARASWAT_PURPOSE_RTGS_RULE: SeedRule = {
  id: "saraswat-purpose-rtgs-v1",
  label: "Saraswat Bank RTGS",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `(?:Dear Customer,\\s+)?Your\\s+(?:A\\/c\\s+no\\.|account\\s+no\\.\\s+ending\\s+with|A\\/c)\\s+(?:ending\\s+with\\s+)?(?<last4>[\\d*xX]+)\\s+(?:is\\s+)?(?:credited|debited)\\s+with\\s+(?:INR|Rs\\.?)\\s*(?<amount>${AMT})\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{4})\\s+for\\s+RTGS(?:\\.\\s+Current|\\s+Current|$)`,
  typeMode: "AUTO",
  merchantConst: "RTGS Transfer",
  dateFormats: ["dd-MM-yyyy"],
};

/**
 * IMPS transaction rule.
 */
export const SARASWAT_PURPOSE_IMPS_RULE: SeedRule = {
  id: "saraswat-purpose-imps-v1",
  label: "Saraswat Bank IMPS",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `(?:Dear Customer,\\s+)?Your\\s+(?:A\\/c\\s+no\\.|account\\s+no\\.\\s+ending\\s+with|A\\/c)\\s+(?:ending\\s+with\\s+)?(?<last4>[\\d*xX]+)\\s+(?:is\\s+)?(?:credited|debited)\\s+with\\s+(?:INR|Rs\\.?)\\s*(?<amount>${AMT})\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{4})\\s+for\\s+IMPS(?:\\.\\s+Current|\\s+Current|$)`,
  typeMode: "AUTO",
  merchantConst: "IMPS Transfer",
  dateFormats: ["dd-MM-yyyy"],
};

/**
 * Generic rule for transaction purposes using the "for" keyword.
 * Kotlin extracts uppercase letters/dots after "for".
 */
export const SARASWAT_PURPOSE_GENERIC_RULE: SeedRule = {
  id: "saraswat-purpose-generic-v1",
  label: "Saraswat Bank transaction with purpose",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `(?:Dear Customer,\\s+)?Your\\s+(?:A\\/c\\s+no\\.|account\\s+no\\.\\s+ending\\s+with|A\\/c)\\s+(?:ending\\s+with\\s+)?(?<last4>[\\d*xX]+)\\s+(?:is\\s+)?(?:credited|debited)\\s+with\\s+(?:INR|Rs\\.?)\\s*(?<amount>${AMT})\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{4})\\s+for\\s+(?<merchant>[A-Z.]+?)(?:\\.\\s+Current|\\s+Current|$)`,
  typeMode: "AUTO",
  dateFormats: ["dd-MM-yyyy"],
};

/**
 * Rule for ATM withdrawals.
 * Kotlin returns "ATM Withdrawal" if contains "ATM" or "withdrawn".
 */
export const SARASWAT_ATM_WITHDRAWAL_RULE: SeedRule = {
  id: "saraswat-atm-withdrawal-v1",
  label: "Saraswat Bank ATM withdrawal",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `(?:Dear Customer,\\s+)?Your\\s+(?:A\\/c\\s+no\\.|account\\s+no\\.\\s+ending\\s+with|A\\/c)\\s+(?:ending\\s+with\\s+)?(?<last4>[\\d*xX]+)\\s+(?:is\\s+)?(?:debited|credited|withdrawn)\\s+with\\s+(?:INR|Rs\\.?)\\s*(?<amount>${AMT})\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{4})\\s+(?:for\\s+|towards\\s+|withdrawn\\s+from\\s+)?(?:ATM|withdrawn)(?:[^.]*?)(?:\\.\\s+Current|\\s+Current|$)`,
  typeMode: "AUTO",
  merchantConst: "ATM Withdrawal",
  dateFormats: ["dd-MM-yyyy"],
};

/**
 * Alternative rule for standalone withdrawn formats.
 */
export const SARASWAT_WITHDRAWN_RULE: SeedRule = {
  id: "saraswat-withdrawn-v1",
  label: "Saraswat Bank ATM withdrawal (alternative)",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `(?:INR|Rs\\.?)\\s*(?<amount>${AMT})\\s+(?:is\\s+)?withdrawn\\s+(?:from|using)\\s+(?:A\\/c\\s+no\\.|account\\s+no\\.\\s+ending\\s+with|A\\/c)\\s+(?:ending\\s+with\\s+)?(?<last4>[\\d*xX]+)\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{4})`,
  typeMode: "DEBIT",
  merchantConst: "ATM Withdrawal",
  dateFormats: ["dd-MM-yyyy"],
};

export const SARASWAT_BANK_RULES: SeedRule[] = [
  SARASWAT_TOWARDS_RULE,
  SARASWAT_PURPOSE_SI_RULE,
  SARASWAT_PURPOSE_NEFT_RULE,
  SARASWAT_PURPOSE_RTGS_RULE,
  SARASWAT_PURPOSE_IMPS_RULE,
  SARASWAT_PURPOSE_GENERIC_RULE,
  SARASWAT_ATM_WITHDRAWAL_RULE,
  SARASWAT_WITHDRAWN_RULE,
];

/**
 * Retrofits the Saraswat Co-operative Bank senders + parsing rules onto an existing
 * install. Idempotent via FLAG; the allowlist inserts also use OR IGNORE.
 */
export async function seedSaraswatBank(db: SQLiteDatabase): Promise<void> {
  const done = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM app_kv WHERE key = ?",
    [FLAG]
  );
  if (done) return;

  for (const pattern of SENDER_PATTERNS) {
    await db.runAsync(
      "INSERT OR IGNORE INTO sender_allowlist (id, pattern, label, enabled) VALUES (?, ?, ?, 1)",
      [newId(), pattern, "Saraswat Co-operative Bank"]
    );
  }

  // Preserve defined rule order (evaluating first elements first by giving them higher priority)
  let priority = 100 + SARASWAT_BANK_RULES.length;
  for (const r of SARASWAT_BANK_RULES) {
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
        priority--,
        Date.now(),
      ]
    );
  }

  await db.runAsync(
    "INSERT OR REPLACE INTO app_kv (key, value) VALUES (?, ?)",
    [FLAG, String(Date.now())]
  );
}

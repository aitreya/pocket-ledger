import type { SQLiteDatabase } from "expo-sqlite";
import { newId } from "@/lib/id";
import type { SeedRule } from "./seedParsingRules";

/**
 * One-shot flag so this also retrofits installs whose
 * sender_allowlist/parsing_rules tables are already non-empty.
 */
const FLAG = "seed:unionBank:done";

const AMT = "[\\d,]+(?:\\.\\d+)?";

const SENDER_PATTERNS = ["*UNIONB*", "*UBOI*", "*UNIONBANK*"];
const SENDER_PATTERN = SENDER_PATTERNS.join("|");

const DATE_FORMATS = [
  "dd-MM-yyyy HH:mm:ss",
  "dd-MM-yyyy hh:mm:ss a",
  "dd-MM-yy HH:mm:ss",
  "dd-MM-yy hh:mm:ss a",
];

export const UNION_UPI_DEBIT_RULE: SeedRule = {
  id: "union-upi-debit-v1",
  label: "Union Bank UPI debit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `A\\/[Cc]\\s+[*X]?(?<last4>\\d{4})\\s+Debited\\s+for\\s+(?:Rs|INR)[:.]?\\s*(?<amount>${AMT})\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{4}\\s+\\d{2}:\\d{2}:\\d{2})\\s+by\\s+UPI[/:]?\\s*(?<merchant>[^,./\\n]+?)(?:[/\\s]+ref\\s+no\\s+(?<ref>\\w+))?(?:\\s+Avl\\s+Bal|$)`,
  typeMode: "DEBIT",
  dateFormats: DATE_FORMATS,
};

export const UNION_UPI_CREDIT_RULE: SeedRule = {
  id: "union-upi-credit-v1",
  label: "Union Bank UPI credit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `A\\/[Cc]\\s+[*X]?(?<last4>\\d{4})\\s+Credited\\s+for\\s+(?:Rs|INR)[:.]?\\s*(?<amount>${AMT})\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{4}\\s+\\d{2}:\\d{2}:\\d{2})\\s+(?:by|transfer\\s+from)\\s+UPI[/:]?\\s*(?<merchant>[^,./\\n]+?)(?:[/\\s]+ref\\s+no\\s+(?<ref>\\w+))?(?:\\s+Avl\\s+Bal|$)`,
  typeMode: "CREDIT",
  dateFormats: DATE_FORMATS,
};

export const UNION_UPI_VPA_DEBIT_RULE: SeedRule = {
  id: "union-upi-vpa-debit-v1",
  label: "Union Bank UPI debit (VPA)",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `A\\/[Cc]\\s+[*X]?(?<last4>\\d{4})\\s+Debited\\s+for\\s+(?:Rs|INR)[:.]?\\s*(?<amount>${AMT})\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{4}\\s+\\d{2}:\\d{2}:\\d{2})\\s+(?:by\\s+)?VPA\\s+(?<merchant>[^@\\s]+)@\\S+(?:\\s+ref\\s+no\\s+(?<ref>\\w+))?(?:\\s+Avl\\s+Bal|$)`,
  typeMode: "DEBIT",
  dateFormats: DATE_FORMATS,
};

export const UNION_UPI_VPA_CREDIT_RULE: SeedRule = {
  id: "union-upi-vpa-credit-v1",
  label: "Union Bank UPI credit (VPA)",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `A\\/[Cc]\\s+[*X]?(?<last4>\\d{4})\\s+Credited\\s+for\\s+(?:Rs|INR)[:.]?\\s*(?<amount>${AMT})\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{4}\\s+\\d{2}:\\d{2}:\\d{2})\\s+(?:by|transfer\\s+from)\\s+VPA\\s+(?<merchant>[^@\\s]+)@\\S+(?:\\s+ref\\s+no\\s+(?<ref>\\w+))?(?:\\s+Avl\\s+Bal|$)`,
  typeMode: "CREDIT",
  dateFormats: DATE_FORMATS,
};

export const UNION_MOB_DEBIT_RULE: SeedRule = {
  id: "union-mob-debit-v1",
  label: "Union Bank mobile banking debit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `A\\/[Cc]\\s+[*X]?(?<last4>\\d{4})\\s+Debited\\s+for\\s+(?:Rs|INR)[:.]?\\s*(?<amount>${AMT})\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{4}\\s+\\d{2}:\\d{2}:\\d{2})\\s+by\\s+Mob\\s+Bk(?:\\s+ref\\s+no\\s+(?<ref>\\w+))?(?:\\s+Avl\\s+Bal|$)`,
  typeMode: "DEBIT",
  merchantConst: "Mobile Banking Transfer",
  dateFormats: DATE_FORMATS,
};

export const UNION_MOB_CREDIT_RULE: SeedRule = {
  id: "union-mob-credit-v1",
  label: "Union Bank mobile banking credit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `A\\/[Cc]\\s+[*X]?(?<last4>\\d{4})\\s+Credited\\s+for\\s+(?:Rs|INR)[:.]?\\s*(?<amount>${AMT})\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{4}\\s+\\d{2}:\\d{2}:\\d{2})\\s+by\\s+Mob\\s+Bk(?:\\s+ref\\s+no\\s+(?<ref>\\w+))?(?:\\s+Avl\\s+Bal|$)`,
  typeMode: "CREDIT",
  merchantConst: "Mobile Banking Transfer",
  dateFormats: DATE_FORMATS,
};

export const UNION_ATM_WITHDRAWAL_RULE: SeedRule = {
  id: "union-atm-withdrawal-v1",
  label: "Union Bank ATM withdrawal",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `A\\/[Cc]\\s+[*X]?(?<last4>\\d{4})\\s+Debited\\s+for\\s+(?:Rs|INR)[:.]?\\s*(?<amount>${AMT})\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{4}\\s+\\d{2}:\\d{2}:\\d{2})\\s+(?:through|at|via)\\s+ATM(?:\\s+at\\s+(?<merchant>[^.]+?))?\\s*(?:ref\\s+no\\s+(?<ref>\\w+))?(?:\\s+Avl\\s+Bal|$)`,
  typeMode: "DEBIT",
  merchantConst: "ATM Withdrawal",
  dateFormats: DATE_FORMATS,
};

export const UNION_GENERIC_DEBIT_RULE: SeedRule = {
  id: "union-generic-debit-v1",
  label: "Union Bank debit (generic)",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `A\\/[Cc]\\s+[*X]?(?<last4>\\d{4})\\s+Debited\\s+for\\s+(?:Rs|INR)[:.]?\\s*(?<amount>${AMT})\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{4}\\s+\\d{2}:\\d{2}:\\d{2})\\s+(?:by\\s+)?(?:transfer\\s+)?to\\s+(?<merchant>[^.]+?)(?:\\s+ref\\s+no\\s+(?<ref>\\w+))?(?:\\s+Avl\\s+Bal|$)`,
  typeMode: "DEBIT",
  dateFormats: DATE_FORMATS,
};

export const UNION_GENERIC_CREDIT_RULE: SeedRule = {
  id: "union-generic-credit-v1",
  label: "Union Bank credit (generic)",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `A\\/[Cc]\\s+[*X]?(?<last4>\\d{4})\\s+Credited\\s+for\\s+(?:Rs|INR)[:.]?\\s*(?<amount>${AMT})\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{4}\\s+\\d{2}:\\d{2}:\\d{2})\\s+(?:by\\s+)?(?:transfer\\s+)?from\\s+(?<merchant>[^.]+?)(?:\\s+ref\\s+no\\s+(?<ref>\\w+))?(?:\\s+Avl\\s+Bal|$)`,
  typeMode: "CREDIT",
  dateFormats: DATE_FORMATS,
};

export const UNION_UPI_DEBIT_ALT_RULE: SeedRule = {
  id: "union-upi-debit-alt-v1",
  label: "Union Bank UPI debit (alternative)",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `(?:A\\/[Cc]\\s*|Account\\s*|Acc\\s*)[*X]?(?<last4>\\d{4})\\s+Debited\\s+for\\s+(?:Rs|INR)[:.]?\\s*(?<amount>${AMT})\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2,4}\\s+\\d{2}:\\d{2}:\\d{2})\\s+by\\s+UPI[/:]?\\s*(?<merchant>[^,./\\n]+?)(?:[/\\s]+(?:ref\\s+no\\s+|ref[:#]?\\s*|reference[:#]?\\s*|txn[:#]?\\s*)(?<ref>\\w+))?(?:\\s+Avl\\s+Bal|$)`,
  typeMode: "DEBIT",
  dateFormats: DATE_FORMATS,
};

export const UNION_UPI_CREDIT_ALT_RULE: SeedRule = {
  id: "union-upi-credit-alt-v1",
  label: "Union Bank UPI credit (alternative)",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `(?:A\\/[Cc]\\s*|Account\\s*|Acc\\s*)[*X]?(?<last4>\\d{4})\\s+Credited\\s+for\\s+(?:Rs|INR)[:.]?\\s*(?<amount>${AMT})\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2,4}\\s+\\d{2}:\\d{2}:\\d{2})\\s+(?:by|transfer\\s+from)\\s+UPI[/:]?\\s*(?<merchant>[^,./\\n]+?)(?:[/\\s]+(?:ref\\s+no\\s+|ref[:#]?\\s*|reference[:#]?\\s*|txn[:#]?\\s*)(?<ref>\\w+))?(?:\\s+Avl\\s+Bal|$)`,
  typeMode: "CREDIT",
  dateFormats: DATE_FORMATS,
};

export const UNION_UPI_VPA_DEBIT_ALT_RULE: SeedRule = {
  id: "union-upi-vpa-debit-alt-v1",
  label: "Union Bank UPI debit (VPA alternative)",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `(?:A\\/[Cc]\\s*|Account\\s*|Acc\\s*)[*X]?(?<last4>\\d{4})\\s+Debited\\s+for\\s+(?:Rs|INR)[:.]?\\s*(?<amount>${AMT})\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2,4}\\s+\\d{2}:\\d{2}:\\d{2})\\s+(?:by\\s+)?VPA\\s+(?<merchant>[^@\\s]+)@\\S+(?:\\s+(?:ref\\s+no\\s+|ref[:#]?\\s*|reference[:#]?\\s*|txn[:#]?\\s*)(?<ref>\\w+))?(?:\\s+Avl\\s+Bal|$)`,
  typeMode: "DEBIT",
  dateFormats: DATE_FORMATS,
};

export const UNION_UPI_VPA_CREDIT_ALT_RULE: SeedRule = {
  id: "union-upi-vpa-credit-alt-v1",
  label: "Union Bank UPI credit (VPA alternative)",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `(?:A\\/[Cc]\\s*|Account\\s*|Acc\\s*)[*X]?(?<last4>\\d{4})\\s+Credited\\s+for\\s+(?:Rs|INR)[:.]?\\s*(?<amount>${AMT})\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2,4}\\s+\\d{2}:\\d{2}:\\d{2})\\s+(?:by|transfer\\s+from)\\s+VPA\\s+(?<merchant>[^@\\s]+)@\\S+(?:\\s+(?:ref\\s+no\\s+|ref[:#]?\\s*|reference[:#]?\\s*|txn[:#]?\\s*)(?<ref>\\w+))?(?:\\s+Avl\\s+Bal|$)`,
  typeMode: "CREDIT",
  dateFormats: DATE_FORMATS,
};

export const UNION_MOB_DEBIT_ALT_RULE: SeedRule = {
  id: "union-mob-debit-alt-v1",
  label: "Union Bank mobile banking debit (alternative)",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `(?:A\\/[Cc]\\s*|Account\\s*|Acc\\s*)[*X]?(?<last4>\\d{4})\\s+Debited\\s+for\\s+(?:Rs|INR)[:.]?\\s*(?<amount>${AMT})\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2,4}\\s+\\d{2}:\\d{2}:\\d{2})\\s+by\\s+Mob\\s+Bk(?:\\s+(?:ref\\s+no\\s+|ref[:#]?\\s*|reference[:#]?\\s*|txn[:#]?\\s*)(?<ref>\\w+))?(?:\\s+Avl\\s+Bal|$)`,
  typeMode: "DEBIT",
  merchantConst: "Mobile Banking Transfer",
  dateFormats: DATE_FORMATS,
};

export const UNION_MOB_CREDIT_ALT_RULE: SeedRule = {
  id: "union-mob-credit-alt-v1",
  label: "Union Bank mobile banking credit (alternative)",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `(?:A\\/[Cc]\\s*|Account\\s*|Acc\\s*)[*X]?(?<last4>\\d{4})\\s+Credited\\s+for\\s+(?:Rs|INR)[:.]?\\s*(?<amount>${AMT})\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2,4}\\s+\\d{2}:\\d{2}:\\d{2})\\s+by\\s+Mob\\s+Bk(?:\\s+(?:ref\\s+no\\s+|ref[:#]?\\s*|reference[:#]?\\s*|txn[:#]?\\s*)(?<ref>\\w+))?(?:\\s+Avl\\s+Bal|$)`,
  typeMode: "CREDIT",
  merchantConst: "Mobile Banking Transfer",
  dateFormats: DATE_FORMATS,
};

export const UNION_ATM_WITHDRAWAL_ALT_RULE: SeedRule = {
  id: "union-atm-withdrawal-alt-v1",
  label: "Union Bank ATM withdrawal (alternative)",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `(?:A\\/[Cc]\\s*|Account\\s*|Acc\\s*)[*X]?(?<last4>\\d{4})\\s+(?:Debited|debited|Withdrawn|withdrawn)\\s+(?:for|of)?\\s*(?:Rs|INR)[:.]?\\s*(?<amount>${AMT})\s+on\s+(?<date>\d{2}-\d{2}-\d{2,4}\s+\d{2}:\d{2}:\d{2})\s+(?:through|at|via)\s+ATM(?:\\s+at\\s+(?<merchant>[^.]+?))?\\s*(?:(?:ref\\s+no\\s+|ref[:#]?\\s*|reference[:#]?\\s*|txn[:#]?\\s*)(?<ref>\w+))?(?:\\s+Avl\\s+Bal|$)`,
  typeMode: "DEBIT",
  merchantConst: "ATM Withdrawal",
  dateFormats: DATE_FORMATS,
};

export const UNION_GENERIC_DEBIT_ALT_RULE: SeedRule = {
  id: "union-generic-debit-alt-v1",
  label: "Union Bank debit (generic alternative)",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `(?:A\\/[Cc]\\s*|Account\\s*|Acc\\s*)[*X]?(?<last4>\\d{4})\\s+(?:Debited|debited|spent|paid|transferred)\\s+(?:for|of)?\\s*(?:Rs|INR)[:.]?\\s*(?<amount>${AMT})\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2,4}\\s+\\d{2}:\\d{2}:\\d{2})\s+(?:by\s+)?(?:transfer\s+)?to\s+(?<merchant>[^.]+?)(?:\s+(?:ref\s+no\s+|ref[:#]?\\s*|reference[:#]?\\s*|txn[:#]?\\s*)(?<ref>\w+))?(?:\s+Avl\s+Bal|$)`,
  typeMode: "DEBIT",
  dateFormats: DATE_FORMATS,
};

export const UNION_GENERIC_CREDIT_ALT_RULE: SeedRule = {
  id: "union-generic-credit-alt-v1",
  label: "Union Bank credit (generic alternative)",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `(?:A\\/[Cc]\\s*|Account\\s*|Acc\\s*)[*X]?(?<last4>\\d{4})\\s+(?:Credited|credited|received|deposited|transferred)\\s+(?:for|of)?\\s*(?:Rs|INR)[:.]?\\s*(?<amount>${AMT})\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2,4}\\s+\\d{2}:\\d{2}:\\d{2})\s+(?:by\s+)?(?:transfer\s+)?from\s+(?<merchant>[^.]+?)(?:\s+(?:ref\s+no\s+|ref[:#]?\\s*|reference[:#]?\\s*|txn[:#]?\\s*)(?<ref>\w+))?(?:\s+Avl\s+Bal|$)`,
  typeMode: "CREDIT",
  dateFormats: DATE_FORMATS,
};

export const UNION_BANK_RULES: SeedRule[] = [
  UNION_UPI_DEBIT_RULE,
  UNION_UPI_CREDIT_RULE,
  UNION_UPI_VPA_DEBIT_RULE,
  UNION_UPI_VPA_CREDIT_RULE,
  UNION_MOB_DEBIT_RULE,
  UNION_MOB_CREDIT_RULE,
  UNION_ATM_WITHDRAWAL_RULE,
  UNION_GENERIC_DEBIT_RULE,
  UNION_GENERIC_CREDIT_RULE,
  UNION_UPI_DEBIT_ALT_RULE,
  UNION_UPI_CREDIT_ALT_RULE,
  UNION_UPI_VPA_DEBIT_ALT_RULE,
  UNION_UPI_VPA_CREDIT_ALT_RULE,
  UNION_MOB_DEBIT_ALT_RULE,
  UNION_MOB_CREDIT_ALT_RULE,
  UNION_ATM_WITHDRAWAL_ALT_RULE,
  UNION_GENERIC_DEBIT_ALT_RULE,
  UNION_GENERIC_CREDIT_ALT_RULE,
];

export async function seedUnionBank(db: SQLiteDatabase): Promise<void> {
  const done = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM app_kv WHERE key = ?",
    [FLAG]
  );
  if (done) return;

  for (const pattern of SENDER_PATTERNS) {
    await db.runAsync(
      "INSERT OR IGNORE INTO sender_allowlist (id, pattern, label, enabled) VALUES (?, ?, ?, 1)",
      [newId(), pattern, "Union Bank of India"]
    );
  }

  let priority = 100;
  for (const r of UNION_BANK_RULES) {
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

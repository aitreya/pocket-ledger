import type { SQLiteDatabase } from "expo-sqlite";
import { newId } from "@/lib/id";
import type { SeedRule } from "./seedParsingRules";

/**
 * One-shot flag so this also retrofits installs whose
 * sender_allowlist/parsing_rules tables are already non-empty.
 */
const FLAG = "seed:cityUnionBank:done";

const AMT = "[\\d,]+(?:\\.\\d+)?";

/**
 * City Union Bank's Kotlin `canHandle()` accepts senders containing
 * "CUBANK", "CUBLTD", or "CUB".
 */
const SENDER_PATTERNS = ["*CUBANK*", "*CUBLTD*", "*CUB*"];
const SENDER_PATTERN = SENDER_PATTERNS.join("|");

/**
 * UPI debit: "Your a/c no. XXXXXXXXXXXXXXX is debited for Rs.111.00 on 01-09-2025 and credited to a/c no. YYYYYYYYYYYYYYY (UPI Ref no 123456789012)"
 */
export const CITY_UNION_UPI_DEBIT_RULE: SeedRule = {
  id: "cityunion-upi-debit-v1",
  label: "City Union Bank UPI debit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Your\\s+a\\/c\\s+no\\.\\s+(?<last4>[X\\d]+)\\s+is\\s+debited\\s+for\\s+(?:Rs\\.?|INR)\\s*(?<amount>${AMT})\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{4})\\s+and\\s+credited\\s+to\\s+a\\/c\\s+no\\.\\s+[A-Z0-9]+\\s+\\(UPI\\s+Ref\\s+no\\s+(?<ref>\\d+)\\)`,
  typeMode: "DEBIT",
  merchantConst: "UPI Transfer",
  dateFormats: ["dd-MM-yyyy"],
};

/**
 * UPI credit: "Your a/c no. XXXXXXXXXXXXXXX is credited for Rs.111.00 on 01-09-2025 and debited from a/c no. YYYYYYYYYYYYYYY (UPI Ref no 123456789012)"
 */
export const CITY_UNION_UPI_CREDIT_RULE: SeedRule = {
  id: "cityunion-upi-credit-v1",
  label: "City Union Bank UPI credit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Your\\s+a\\/c\\s+no\\.\\s+(?<last4>[X\\d]+)\\s+is\\s+credited\\s+for\\s+(?:Rs\\.?|INR)\\s*(?<amount>${AMT})\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{4})\\s+and\\s+debited\\s+from\\s+a\\/c\\s+no\\.\\s+[A-Z0-9]+\\s+\\(UPI\\s+Ref\\s+no\\s+(?<ref>\\d+)\\)`,
  typeMode: "CREDIT",
  merchantConst: "UPI Transfer",
  dateFormats: ["dd-MM-yyyy"],
};

/**
 * Account debit: "Your a/c no. XXXXXXXXXXXXXXX is debited for Rs.111.00 on 01-09-2025 and credited to a/c no. YYYYYYYYYYYYYYY"
 */
export const CITY_UNION_ACCOUNT_DEBIT_RULE: SeedRule = {
  id: "cityunion-account-debit-v1",
  label: "City Union Bank account debit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Your\\s+a\\/c\\s+no\\.\\s+(?<last4>[X\\d]+)\\s+is\\s+debited\\s+for\\s+(?:Rs\\.?|INR)\\s*(?<amount>${AMT})\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{4})\\s+and\\s+credited\\s+to\\s+a\\/c\\s+no\\.\\s+[A-Z0-9]+\\s*$`,
  typeMode: "DEBIT",
  merchantConst: "Account Transfer",
  dateFormats: ["dd-MM-yyyy"],
};

/**
 * Account credit: "Your a/c no. XXXXXXXXXXXXXXX is credited for Rs.111.00 on 01-09-2025 and debited from a/c no. YYYYYYYYYYYYYYY"
 */
export const CITY_UNION_ACCOUNT_CREDIT_RULE: SeedRule = {
  id: "cityunion-account-credit-v1",
  label: "City Union Bank account credit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Your\\s+a\\/c\\s+no\\.\\s+(?<last4>[X\\d]+)\\s+is\\s+credited\\s+for\\s+(?:Rs\\.?|INR)\\s*(?<amount>${AMT})\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{4})\\s+and\\s+debited\\s+from\\s+a\\/c\\s+no\\.\\s+[A-Z0-9]+\\s*$`,
  typeMode: "CREDIT",
  merchantConst: "Account Transfer",
  dateFormats: ["dd-MM-yyyy"],
};

/**
 * NEFT credit: "Savings No XXXXXXXXXXXXXXX credited with INR 111.00 towards BY NEFT TRF:AMBANI YYYYYYYYYYYYYYY: on 01-SEP-2025. Avl Bal 120.00"
 */
export const CITY_UNION_NEFT_CREDIT_RULE: SeedRule = {
  id: "cityunion-neft-credit-v1",
  label: "City Union Bank NEFT credit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Savings\\s+No\\s+(?<last4>[X\\d]+)\\s+credited\\s+with\\s+INR\\s*(?<amount>${AMT})\\s+towards\\s+BY\\s+NEFT\\s+TRF:(?<merchant>[^:]+?):\\s+on\\s+(?<date>\\d{2}-[A-Za-z]{3}-\\d{4})(?:\\.\\s+Avl\\s+Bal\\s+${AMT})?\\s*$`,
  typeMode: "CREDIT",
  dateFormats: ["dd-MMM-yyyy"],
};

export const CITY_UNION_BANK_RULES: SeedRule[] = [
  CITY_UNION_UPI_DEBIT_RULE,
  CITY_UNION_UPI_CREDIT_RULE,
  CITY_UNION_ACCOUNT_DEBIT_RULE,
  CITY_UNION_ACCOUNT_CREDIT_RULE,
  CITY_UNION_NEFT_CREDIT_RULE,
];

export async function seedcityUnionBank(db: SQLiteDatabase): Promise<void> {
  const done = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM app_kv WHERE key = ?",
    [FLAG]
  );
  if (done) return;

  for (const pattern of SENDER_PATTERNS) {
    await db.runAsync(
      "INSERT OR IGNORE INTO sender_allowlist (id, pattern, label, enabled) VALUES (?, ?, ?, 1)",
      [newId(), pattern, "City Union Bank"]
    );
  }

  let priority = 100;
  for (const r of CITY_UNION_BANK_RULES) {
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

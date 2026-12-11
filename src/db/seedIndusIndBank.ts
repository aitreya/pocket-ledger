import type { SQLiteDatabase } from "expo-sqlite";
import { newId } from "@/lib/id";
import type { SeedRule } from "./seedParsingRules";

/**
 * One-shot flag (see seedYesBankRcs) so this also retrofits installs whose
 * sender_allowlist/parsing_rules tables are already non-empty.
 */
const FLAG = "seed:indusindBank:done";

const AMT = "[\\d,]+(?:\\.\\d+)?";

/**
 * IndusInd Bank's Kotlin `canHandle()` accepts any sender that is "INDUSB", "INDUSIND",
 * contains "INDUSIND BANK", or matches regexes like `^[A-Z]{2}-INDUSB(?:-[A-Z])?$`,
 * `^[A-Z]{2}-INDUSIND(?:-[A-Z])?$`, or `^[A-Z]{2}-INDUS(?:[A-Z]{2,})?-[A-Z]$`. Note the
 * last regex's middle group is optional — a bare "XX-INDUS-S" is a valid match that
 * contains neither "INDUSB" nor "INDUSIND" as a substring, so those two stems alone do
 * NOT cover every case. A single "*INDUS*" substring glob is a true superset of every
 * branch above (all of them contain the literal "INDUS"), so it's used instead.
 */
const SENDER_PATTERNS = ["*INDUS*"];
const SENDER_PATTERN = SENDER_PATTERNS.join("|");

/**
 * UPI Debit rule: e.g., "Rs. 5,000.00 debited from A/c XX1234 towards merchant@ybl on 07-07-26. Ref no. 123456789012."
 */
export const INDUSIND_UPI_DEBIT_RULE: SeedRule = {
  id: "indusind-upi-debit-v1",
  label: "IndusInd Bank UPI debit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `(?:INR|Rs\\.?|₹)\\s*(?<amount>${AMT})\\s+debited from (?:A\\/c|account|A\\/C)\\s+(?<last4>[*Xx\\d]+)\\s+towards\\s+(?<merchant>[^@/\\s]+?)(?:[@/]\\S+)?\\s+on\\s+(?<date>\\d{2}[-\\/]\\d{2}[-\\/]\\d{2,4})(?:\\.\\s*(?:IMPS\\s+)?Ref\\s+no\\.\\s*(?<ref>\\d+))?`,
  typeMode: "DEBIT",
  dateFormats: ["dd-MM-yy", "dd/MM/yy", "dd-MM-yyyy", "dd/MM/yyyy"],
};

/**
 * UPI Credit rule: e.g., "Rs. 1,000.00 credited to A/c XX1234 from sender@ybl on 07-07-26. Ref no. 123456789012."
 */
export const INDUSIND_UPI_CREDIT_RULE: SeedRule = {
  id: "indusind-upi-credit-v1",
  label: "IndusInd Bank UPI credit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `(?:INR|Rs\\.?|₹)\\s*(?<amount>${AMT})\\s+credited to (?:your )?(?:A\\/c|account|A\\/C)\\s+(?<last4>[*Xx\\d]+)\\s+from\\s+(?<merchant>[^@/\\s]+?)(?:[@/]\\S+)?\\s+on\\s+(?<date>\\d{2}[-\\/]\\d{2}[-\\/]\\d{2,4})(?:\\.\\s*(?:IMPS\\s+)?Ref\\s+no\\.\\s*(?<ref>\\d+))?`,
  typeMode: "CREDIT",
  dateFormats: ["dd-MM-yy", "dd/MM/yy", "dd-MM-yyyy", "dd/MM/yyyy"],
};

/**
 * Card spend rule: e.g., "Rs. 1,500.00 spent on IndusInd Card XX1234 at AMAZON on 07-07-26. Ref 987654321."
 * Kotlin sets TransactionType.CREDIT for card spends to enable available limit extraction,
 * but per this app's DEBIT/CREDIT ledger convention, we map it to DEBIT (money leaving account).
 */
export const INDUSIND_CARD_SPEND_RULE: SeedRule = {
  id: "indusind-card-spend-v1",
  label: "IndusInd Bank card spend",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `(?:INR|Rs\\.?|₹)\\s*(?<amount>${AMT})\\s+(?:spent|paid|purchase) on (?:your )?(?:IndusInd(?: Bank)? )?(?:Credit |Debit )?Card\\s+(?<last4>[*Xx\\d]+)\\s+at\\s+(?<merchant>.+?)\\s+on\\s+(?<date>\\d{2}[-\\/]\\d{2}[-\\/]\\d{2,4})(?:\\.\\s*(?:Ref|RRN|Ref no\\.?)\\s*(?<ref>\\d+))?`,
  typeMode: "DEBIT",
  dateFormats: ["dd-MM-yy", "dd/MM/yy", "dd-MM-yyyy", "dd/MM/yyyy"],
};

/**
 * ATM Withdrawal rule: e.g., "Rs. 2,000.00 withdrawn from A/c XX1234 through ATM on 07-07-26."
 */
export const INDUSIND_ATM_WITHDRAWAL_RULE: SeedRule = {
  id: "indusind-atm-withdrawal-v1",
  label: "IndusInd Bank ATM withdrawal",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `(?:INR|Rs\\.?|₹)\\s*(?<amount>${AMT})\\s+withdrawn from (?:A\\/c|account|A\\/C)\\s+(?<last4>[*Xx\\d]+)\\s+through ATM\\s+on\\s+(?<date>\\d{2}[-\\/]\\d{2}[-\\/]\\d{2,4})`,
  typeMode: "DEBIT",
  merchantConst: "Cash Withdrawal",
  dateFormats: ["dd-MM-yy", "dd/MM/yy", "dd-MM-yyyy", "dd/MM/yyyy"],
};

/**
 * Account Deposit/Received rule: e.g., "Rs. 10,000.00 received from account XXXXXXX4321/MADMONEY on 07-07-26."
 */
export const INDUSIND_DEPOSIT_RULE: SeedRule = {
  id: "indusind-deposit-v1",
  label: "IndusInd Bank account deposit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `(?:INR|Rs\\.?|₹)\\s*(?<amount>${AMT})\\s+(?:received|deposited) from account\\s+(?<last4>[*Xx\\d]+)\\/(?<merchant>[^\\s(]+)\\s+on\\s+(?<date>\\d{2}[-\\/]\\d{2}[-\\/]\\d{2,4})`,
  typeMode: "CREDIT",
  dateFormats: ["dd-MM-yy", "dd/MM/yy", "dd-MM-yyyy", "dd/MM/yyyy"],
};

/**
 * Balance reference debit rule: e.g., "Rs. 5,000.00 debited from A/c XX1234 on 07-07-26. Ref no. 123456789012/UPI/MERCHANT.Bal: INR 10,000.00"
 */
export const INDUSIND_BAL_REF_DEBIT_RULE: SeedRule = {
  id: "indusind-bal-ref-debit-v1",
  label: "IndusInd Bank balance reference debit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `(?:INR|Rs\\.?|₹)\\s*(?<amount>${AMT})\\s+debited from (?:A\\/c|account|A\\/C)\\s+(?<last4>[*Xx\\d]+)\\s+on\\s+(?<date>\\d{2}[-\\/]\\d{2}[-\\/]\\d{2,4})\\.?(?:\\s*(?:IMPS\\s+)?Ref\\s+no\\.\\s*(?<ref>\\d+))?(?:\\/\\S+)*?\\/(?<merchant>[^/\\.\\s]+)\\.\\s*Bal`,
  typeMode: "DEBIT",
  dateFormats: ["dd-MM-yy", "dd/MM/yy", "dd-MM-yyyy", "dd/MM/yyyy"],
};

/**
 * Balance reference credit rule: e.g., "Rs. 5,000.00 credited to A/c XX1234 on 07-07-26. Ref no. 123456789012/UPI/MERCHANT.Bal: INR 15,000.00"
 */
export const INDUSIND_BAL_REF_CREDIT_RULE: SeedRule = {
  id: "indusind-bal-ref-credit-v1",
  label: "IndusInd Bank balance reference credit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `(?:INR|Rs\\.?|₹)\\s*(?<amount>${AMT})\\s+credited to (?:your )?(?:A\\/c|account|A\\/C)\\s+(?<last4>[*Xx\\d]+)\\s+on\\s+(?<date>\\d{2}[-\\/]\\d{2}[-\\/]\\d{2,4})\\.?(?:\\s*(?:IMPS\\s+)?Ref\\s+no\\.\\s*(?<ref>\\d+))?(?:\\/\\S+)*?\\/(?<merchant>[^/\\.\\s]+)\\.\\s*Bal`,
  typeMode: "CREDIT",
  dateFormats: ["dd-MM-yy", "dd/MM/yy", "dd-MM-yyyy", "dd/MM/yyyy"],
};

export const INDUSIND_BANK_RULES: SeedRule[] = [
  INDUSIND_UPI_DEBIT_RULE,
  INDUSIND_UPI_CREDIT_RULE,
  INDUSIND_CARD_SPEND_RULE,
  INDUSIND_ATM_WITHDRAWAL_RULE,
  INDUSIND_DEPOSIT_RULE,
  INDUSIND_BAL_REF_DEBIT_RULE,
  INDUSIND_BAL_REF_CREDIT_RULE,
];

/**
 * Retrofits the IndusInd Bank senders + parsing rules onto an existing install.
 */
export async function seedIndusIndBank(db: SQLiteDatabase): Promise<void> {
  const done = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM app_kv WHERE key = ?",
    [FLAG]
  );
  if (done) return;

  for (const pattern of SENDER_PATTERNS) {
    await db.runAsync(
      "INSERT OR IGNORE INTO sender_allowlist (id, pattern, label, enabled) VALUES (?, ?, ?, 1)",
      [newId(), pattern, "IndusInd Bank"]
    );
  }

  let priority = 100;
  for (const r of INDUSIND_BANK_RULES) {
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

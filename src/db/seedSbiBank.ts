import type { SQLiteDatabase } from "expo-sqlite";
import { newId } from "@/lib/id";
import type { SeedRule } from "./seedParsingRules";

/**
 * One-shot flag (see seedYesBankRcs) so this also retrofits installs whose
 * sender_allowlist/parsing_rules tables are already non-empty — the seedV2 /
 * seedParsingRules "only when empty" guards would otherwise skip them forever.
 */
const FLAG = "seed:sbiBank:done";

const AMT = "[\\d,]+(?:\\.\\d+)?";

/**
 * SBI's `canHandle()` (ground-truth Kotlin) accepts senders containing "SBI",
 * "SBIINB", "SBIUPI", "SBICRD", "ATMSBI", "SBI CARDS", the exact IDs "SBIBK"/
 * "SBIBNK", and several DLT `XX-SBIBK[-S/T/P/G]` / `XX-SBI` header shapes.
 * Every one of those substrings contains the literal "SBI", so a single
 * `*SBI*` glob is a faithful (superset-free) port of the whole `canHandle()`.
 */
const SENDER_PATTERN = "*SBI*";

/**
 * SBI UPI debit: "Dear Customer, A/c X1234 debited by 500.00 on 07-07-26 trf
 * to AMAZON SELLER Ref No 123456789012 -SBI". Ground truth composes this from
 * separate `extractAmount` ("debited by" — no "Rs" required), `extractMerchant`
 * ("trf to ... " up to "Ref"), `extractAccountLast4` ("A/c ([X*\d]+)") and
 * `extractReference` ("Ref No.? (\w+)") methods; merged here into one pattern.
 */
export const SBI_UPI_DEBIT_RULE: SeedRule = {
  id: "sbi-upi-debit-v1",
  label: "SBI UPI debit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `A\\/c\\s+(?<last4>[X*\\d]+)\\s+debited\\s+by\\s+(?:Rs\\.?\\s*)?(?<amount>${AMT})\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2})\\s+trf\\s+to\\s+(?<merchant>.+?)\\s+Ref\\s+No\\.?\\s*(?<ref>\\w+)`,
  typeMode: "DEBIT",
  dateFormats: ["dd-MM-yy"],
};

/**
 * SBI UPI credit: "A/c X1234 credited by Rs.500.00 on 07-07-26 transfer from
 * JOHN DOE Ref No 123456789012 -SBI". Merges the `credited by Rs` amount
 * pattern with the `transfer from ...` merchant pattern.
 */
export const SBI_UPI_CREDIT_RULE: SeedRule = {
  id: "sbi-upi-credit-v1",
  label: "SBI UPI credit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `A\\/c\\s+(?<last4>[X*\\d]+)\\s+credited\\s+by\\s+Rs\\.?\\s*(?<amount>${AMT})\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2})\\s+transfer\\s+from\\s+(?<merchant>.+?)\\s+Ref\\s+No\\.?\\s*(?<ref>\\w+)`,
  typeMode: "CREDIT",
  dateFormats: ["dd-MM-yy"],
};

/**
 * SBI debit-card POS spend: "Rs.500.00 spent by SBI Debit Card X1234 done at
 * AMAZON on 07-07-26. Avl Bal Rs.10,000.00 -SBI". `isTransactionMessage`/
 * `extractTransactionType` key off the literal "by SBI Debit Card" substring;
 * `extractMerchant`'s `doneAtPattern` captures up to " on ".
 */
export const SBI_DEBIT_CARD_SPEND_RULE: SeedRule = {
  id: "sbi-debit-card-spend-v1",
  label: "SBI debit-card spend",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Rs\\.?\\s*(?<amount>${AMT})\\s+spent\\s+by\\s+SBI\\s+Debit\\s+Card\\s+(?<last4>[X*\\d]+)\\s+done\\s+at\\s+(?<merchant>.+?)\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2})`,
  typeMode: "DEBIT",
  dateFormats: ["dd-MM-yy"],
};

/**
 * SBI credit-card spend: "Rs.500.00 spent on your SBI Credit Card ending 1234
 * at AMAZON on 07-07-26. Avl limit is Rs.50,000.00 -SBI". Merges the "Rs ...
 * spent" amount pattern, the "ending (\d{4})" credit-card-last4 pattern, and
 * the "at MERCHANT on \d" credit-card-merchant pattern. Kotlin labels this
 * TransactionType.CREDIT ("spent on credit"), but per this app's DEBIT/CREDIT
 * ledger convention (money leaving the account) it's a DEBIT — matching how
 * hdfc-card-spent-v1 / icici-card-spent-v1 already treat card spend.
 */
export const SBI_CREDIT_CARD_SPEND_RULE: SeedRule = {
  id: "sbi-credit-card-spend-v1",
  label: "SBI credit-card spend",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Rs\\.?\\s*(?<amount>${AMT})\\s+spent\\s+on\\s+your\\s+SBI\\s+Credit\\s+Card\\s+ending\\s+(?<last4>\\d{4})\\s+at\\s+(?<merchant>[A-Za-z0-9\\s&._-]+?)\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2})`,
  typeMode: "DEBIT",
  dateFormats: ["dd-MM-yy"],
};

/**
 * SBI ATM withdrawal (regular): "ATM withdrawal of Rs.5,000.00 done on A/c X1234 at ATM LOCATION on 07-07-26."
 */
export const SBI_ATM_WITHDRAWAL_V1_RULE: SeedRule = {
  id: "sbi-atm-withdrawal-v1",
  label: "SBI ATM withdrawal",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `ATM\\s+withdrawal\\s+of\\s+Rs\\.?\\s*(?<amount>${AMT})\\s+done\\s+on\\s+A\\/c\\s+(?<last4>[X*\\d]+)\\s+at\\s+(?<merchant>.+?)\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2})`,
  typeMode: "DEBIT",
  dateFormats: ["dd-MM-yy"],
};

/**
 * SBI ATM withdrawal (v2): "Rs 5000.00 withdrawn from A/c XX5678 through ATM at LOCATION on 07-07-26."
 */
export const SBI_ATM_WITHDRAWAL_V2_RULE: SeedRule = {
  id: "sbi-atm-withdrawal-v2",
  label: "SBI ATM withdrawal v2",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Rs\\.?\\s*(?<amount>${AMT})\\s+withdrawn\\s+(?:from|using)\\s+A\\/c\\s+(?<last4>[X*\\d]+)\\s+(?:through|at|via)\\s+ATM\\s+(?:at\\s+)?(?<merchant>.+?)\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2})`,
  typeMode: "DEBIT",
  dateFormats: ["dd-MM-yy"],
};

/**
 * SBI Yono Cash withdrawal: "Yono Cash Rs 3000 w/d@SBI ATM S1NW000093009 on 07-07-26"
 */
export const SBI_YONO_CASH_RULE: SeedRule = {
  id: "sbi-yono-cash-v1",
  label: "SBI Yono Cash withdrawal",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Yono\\s+Cash\\s+Rs\\.?\\s*(?<amount>${AMT})\\s+(?<merchant>w\\/d@SBI\\s+ATM\\s+[A-Z0-9]+)(?:\\s+from\\s+A\\/c\\s+(?<last4>[X*\\d]+))?\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2})`,
  typeMode: "DEBIT",
  dateFormats: ["dd-MM-yy"],
};

/**
 * SBI NEFT/IMPS debit: "Dear Customer, Rs.5,000.00 debited from A/c X1234 on 07-07-26 by NEFT:JOHN DOE Ref No 123456789012"
 */
export const SBI_NEFT_IMPS_DEBIT_RULE: SeedRule = {
  id: "sbi-neft-imps-debit-v1",
  label: "SBI NEFT/IMPS debit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Rs\\.?\\s*(?<amount>${AMT})\\s+(?:has\\s+been\\s+)?(?:debited|transferred)\\s+(?:from|using)\\s+A\\/c\\s+(?<last4>[X*\\d]+)\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2})\\s+(?:by\\s+)?(?<merchant>(?:NEFT|IMPS|RTGS)[^:]*:\\s*(?:(?!\\s*Ref\\s+No).)+)(?:\\s+Ref\\s+No\\.?\\s*(?<ref>\\w+))?`,
  typeMode: "DEBIT",
  dateFormats: ["dd-MM-yy"],
};

/**
 * SBI NEFT/IMPS credit: "Dear Customer, Rs.5,000.00 credited to A/c X1234 on 07-07-26 by NEFT:JOHN DOE Ref No 123456789012"
 */
export const SBI_NEFT_IMPS_CREDIT_RULE: SeedRule = {
  id: "sbi-neft-imps-credit-v1",
  label: "SBI NEFT/IMPS credit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Rs\\.?\\s*(?<amount>${AMT})\\s+(?:has\\s+been\\s+)?credited\\s+to\\s+A\\/c\\s+(?<last4>[X*\\d]+)\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2})\\s+(?:by|from)\\s+(?<merchant>(?:NEFT|IMPS|RTGS)[^:]*:\\s*(?:(?!\\s*Ref\\s+No).)+)(?:\\s+Ref\\s+No\\.?\\s*(?<ref>\\w+))?`,
  typeMode: "CREDIT",
  dateFormats: ["dd-MM-yy"],
};

/**
 * SBI Credit Card payment received: "payment of Rs.1,644.55 received towards your SBI Credit Card ending 1234 on 07-07-26."
 */
export const SBI_CREDIT_CARD_PAYMENT_RULE: SeedRule = {
  id: "sbi-credit-card-payment-v1",
  label: "SBI credit-card payment",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `payment\\s+of\\s+Rs\\.?\\s*(?<amount>${AMT})\\s+(?:received\\s+towards|credited\\s+to)\\s+(?:your\\s+)?SBI\\s+Credit\\s+Card\\s+ending\\s+(?<last4>\\d{4})\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2})`,
  typeMode: "CREDIT",
  merchantConst: "SBI CREDIT CARD PAYMENT",
  dateFormats: ["dd-MM-yy"],
};

/**
 * SBI UPI Paid To: "paid to john@upi Rs.500.00 from A/c X1234 on 07-07-26"
 */
export const SBI_UPI_PAID_TO_RULE: SeedRule = {
  id: "sbi-upi-paid-to-v1",
  label: "SBI UPI paid to",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `paid\\s+to\\s+(?<merchant>[\\w.-]+)@[\\w]+\\s+Rs\\.?\\s*(?<amount>${AMT})\\s+from\\s+A\\/c\\s+(?<last4>[X*\\d]+)\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2})`,
  typeMode: "DEBIT",
  dateFormats: ["dd-MM-yy"],
};

/**
 * SBI Transaction number debit: "Dear Customer, A/c X1234 debited on 07-07-26. transaction number 123456 for Rs.383.00 done at MERCHANT"
 */
export const SBI_TXN_NUM_DEBIT_RULE: SeedRule = {
  id: "sbi-txn-num-debit-v1",
  label: "SBI transaction number debit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `A\\/c\\s+(?<last4>[X*\\d]+)\\s+debited\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2})\\.?\\s*transaction\\s+number\\s+(?<ref>\\w+)\\s+for\\s+Rs\\.?\\s*(?<amount>${AMT})\\s+done\\s+at\\s+(?<merchant>[^.\\n]+?)(?:\\.|$)`,
  typeMode: "DEBIT",
  dateFormats: ["dd-MM-yy"],
};

/**
 * SBI General debit: "Rs.5,000.00 debited from A/c X1234 on 07-07-26."
 */
export const SBI_GENERAL_DEBIT_RULE: SeedRule = {
  id: "sbi-general-debit-v1",
  label: "SBI general debit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Rs\\.?\\s*(?<amount>${AMT})\\s+(?:has\\s+been\\s+)?debited\\s+from\\s+A\\/c\\s+(?<last4>[X*\\d]+)\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2})`,
  typeMode: "DEBIT",
  dateFormats: ["dd-MM-yy"],
};

/**
 * SBI General credit: "Rs.5,000.00 credited to A/c X1234 on 07-07-26."
 */
export const SBI_GENERAL_CREDIT_RULE: SeedRule = {
  id: "sbi-general-credit-v1",
  label: "SBI general credit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Rs\\.?\\s*(?<amount>${AMT})\\s+(?:has\\s+been\\s+)?credited\\s+to\\s+A\\/c\\s+(?<last4>[X*\\d]+)\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2})`,
  typeMode: "CREDIT",
  dateFormats: ["dd-MM-yy"],
};

export const SBI_BANK_RULES: SeedRule[] = [
  SBI_UPI_DEBIT_RULE,
  SBI_UPI_CREDIT_RULE,
  SBI_DEBIT_CARD_SPEND_RULE,
  SBI_CREDIT_CARD_SPEND_RULE,
  SBI_ATM_WITHDRAWAL_V1_RULE,
  SBI_ATM_WITHDRAWAL_V2_RULE,
  SBI_YONO_CASH_RULE,
  SBI_NEFT_IMPS_DEBIT_RULE,
  SBI_NEFT_IMPS_CREDIT_RULE,
  SBI_CREDIT_CARD_PAYMENT_RULE,
  SBI_UPI_PAID_TO_RULE,
  SBI_TXN_NUM_DEBIT_RULE,
  SBI_GENERAL_DEBIT_RULE,
  SBI_GENERAL_CREDIT_RULE,
];

/**
 * Retrofits the SBI sender + parsing rules onto an existing install.
 * Idempotent via FLAG; the allowlist insert also uses OR IGNORE against the
 * pattern's own UNIQUE index as a second guard.
 */
export async function seedSbiBank(db: SQLiteDatabase): Promise<void> {
  const done = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM app_kv WHERE key = ?",
    [FLAG]
  );
  if (done) return;

  await db.runAsync(
    "INSERT OR IGNORE INTO sender_allowlist (id, pattern, label, enabled) VALUES (?, ?, ?, 1)",
    [newId(), SENDER_PATTERN, "State Bank of India"]
  );

  let priority = 100;
  for (const r of SBI_BANK_RULES) {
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

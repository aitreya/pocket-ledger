import type { SQLiteDatabase } from "expo-sqlite";
import { newId } from "@/lib/id";
import type { SeedRule } from "./seedParsingRules";

/**
 * One-shot flag (see seedYesBankRcs) so this also retrofits installs whose
 * sender_allowlist/parsing_rules tables are already non-empty — the seedV2 /
 * seedParsingRules "only when empty" guards would otherwise skip them forever.
 */
const FLAG = "seed:kotakBank:done";

const AMT = "[\\d,]+(?:\\.\\d+)?";

/**
 * Kotak's own `canHandle()` matches a DLT short-code regex
 * (`^[A-Z]{2}-KOTAK[A-Z]-[ST]$`, e.g. "AX-KOTAKB-S") OR'd with a plain
 * `contains("KOTAK")` fallback for RCS senders that arrive with a decoded
 * display name ("Kotak", "Kotak Mahindra Bank", "Kotak811") instead of a DLT
 * header. The DLT regex is a strict subset of "contains KOTAK", so a single
 * substring glob reproduces both branches faithfully.
 */
const SENDER_PATTERN = "*KOTAK*";

/**
 * Kotak UPI debit: "Sent Rs.X from Kotak Bank AC XXXX to <upi-id> on
 * DD-MM-YY.UPI Ref ############". The Kotlin parser extracts the merchant
 * from the UPI id's local part (before "@"), stripping an "upi" prefix and
 * routing through a payment-app-id/phone-number heuristic — this regex
 * mirrors the common case by capturing that local part directly.
 */
export const KOTAK_UPI_DEBIT_RULE: SeedRule = {
  id: "kotak-upi-debit-v1",
  label: "Kotak UPI debit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Sent Rs\\.?\\s*(?<amount>${AMT})\\s+from Kotak Bank AC\\s+[Xx*]*(?<last4>\\d{4})\\s+to\\s+(?<merchant>[^\\s@]+)@[^\\s]+\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2})\\.?\\s*UPI Ref\\s+(?<ref>\\d+)`,
  typeMode: "DEBIT",
  dateFormats: ["dd-MM-yy"],
};

/**
 * Kotak UPI credit: "Received Rs.X in your Kotak Bank AC XXXX from <upi-id>
 * on DD-MM-YY.UPI Ref ############". Mirror of the debit shape with
 * "received/from" in place of "sent/to".
 */
export const KOTAK_UPI_CREDIT_RULE: SeedRule = {
  id: "kotak-upi-credit-v1",
  label: "Kotak UPI credit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Received Rs\\.?\\s*(?<amount>${AMT})\\s+in your Kotak Bank AC\\s+[Xx*]*(?<last4>\\d{4})\\s+from\\s+(?<merchant>[^\\s@]+)@[^\\s]+\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2})\\.?\\s*UPI Ref\\s+(?<ref>\\d+)`,
  typeMode: "CREDIT",
  dateFormats: ["dd-MM-yy"],
};

/**
 * Kotak credit-card spend: "Spent Rs.X on your Kotak Bank Credit Card XXXX
 * on DD-MON-YYYY at MERCHANT. Avl limit: INR ...". Merges the Kotlin
 * parser's `cardMerchantPattern` (merchant between "at" and the trailing
 * "." / " Avl") with its `kotakCardPattern` (last4 after "Credit Card").
 * typeMode AUTO because the Kotlin parser's own TransactionType.CREDIT here
 * denotes "this is a credit-card message", not money direction — the actual
 * cash-flow direction is DEBIT (a card purchase), which the "Spent" keyword
 * infers correctly via inferType.
 */
export const KOTAK_CARD_SPEND_RULE: SeedRule = {
  id: "kotak-card-spend-v1",
  label: "Kotak credit-card spend",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Spent Rs\\.?\\s*(?<amount>${AMT})\\s+on your Kotak Bank Credit Card\\s+[Xx*]*(?<last4>\\d{4})\\s+on\\s+(?<date>\\d{1,2}-[A-Za-z]{3}-\\d{2,4})\\s+at\\s+(?<merchant>[^.]+?)(?:\\.|\\s+Avl)`,
  typeMode: "AUTO",
  dateFormats: ["dd-MMM-yy", "d-MMM-yy"],
};

/**
 * Kotak short-SMS UPI debit variant referenced by the Kotlin parser's
 * `kotakMaskedAccountPattern` comment ("Sent Rs.X from XXXXXX9722 to ...")
 * and the lowercase `extractReference` fallback ("UPI ref no. ######"). No
 * "Kotak Bank AC" wording — the masked account appears directly after
 * "from", and the reference phrasing differs from the long-form "UPI Ref".
 */
export const KOTAK_UPI_DEBIT_SHORT_RULE: SeedRule = {
  id: "kotak-upi-debit-short-v1",
  label: "Kotak UPI debit (short SMS)",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Sent Rs\\.?\\s*(?<amount>${AMT})\\s+from\\s+[Xx*]{2,}(?<last4>\\d{4})\\s+to\\s+(?<merchant>[^\\s@]+)@[^\\s]+\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2})\\.?\\s*UPI ref no\\.?\\s+(?<ref>\\d+)`,
  typeMode: "DEBIT",
  dateFormats: ["dd-MM-yy"],
};

/**
 * Kotak debit-card spend (Txn format): "Txn of Rs.626 made on Kotak Debit card
 * XX4493 on 02-07-2018 21:46:30 at MERCHANT. Combined balance in A/c XX1580 is Rs 129.14"
 */
export const KOTAK_DEBIT_CARD_SPEND_TXN_RULE: SeedRule = {
  id: "kotak-debit-card-spend-txn-v1",
  label: "Kotak debit-card spend (Txn)",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Txn of Rs\\.?\\s*(?<amount>${AMT})\\s+made on Kotak Debit card\\s+[Xx*]*(?<last4>\\d{4})\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2,4}(?:\\s+\\d{2}:\\d{2}:\\d{2})?)\\s+at\\s+(?<merchant>[^.]+?)(?:\\.|\\s+Combined|\\s+Avl)`,
  typeMode: "DEBIT",
  dateFormats: ["dd-MM-yyyy HH:mm:ss", "dd-MM-yy HH:mm:ss", "dd-MM-yyyy", "dd-MM-yy"],
};

/**
 * Kotak debit-card spend (spent format): "Rs. 2,500.00 spent on Kotak Debit Card
 * XX5236 on 01-Jul-26 at AMAZON. Avl Bal: INR 73,733.02"
 */
export const KOTAK_DEBIT_CARD_SPEND_RULE: SeedRule = {
  id: "kotak-debit-card-spend-v1",
  label: "Kotak debit-card spend",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Rs\\.?\\s*(?<amount>${AMT})\\s+spent on Kotak Debit Card\\s+[Xx*]*(?<last4>\\d{4})\\s+on\\s+(?<date>\\d{1,2}-[A-Za-z]{3}-\\d{2,4})\\s+at\\s+(?<merchant>[^.]+?)(?:\\.|\\s+Avl|\\s+Bal)`,
  typeMode: "DEBIT",
  dateFormats: ["dd-MMM-yy", "d-MMM-yy", "dd-MMM-yyyy", "d-MMM-yyyy"],
};

/**
 * Kotak ATM withdrawal: "Cash withdrawal of Rs.5,000.00 made on Kotak Debit Card
 * XX1234 on 02-07-2026 at ATM LOCATION. Avl bal is Rs.10,000.00."
 */
export const KOTAK_ATM_WITHDRAWAL_RULE: SeedRule = {
  id: "kotak-atm-withdrawal-v1",
  label: "Kotak ATM withdrawal",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Cash withdrawal of Rs\\.?\\s*(?<amount>${AMT})\\s+made on Kotak Debit Card\\s+[Xx*]*(?<last4>\\d{4})\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2,4}(?:\\s+\\d{2}:\\d{2}:\\d{2})?)\\s+at\\s+(?<merchant>[^.]+?)(?:\\.|\\s+Avl|\\s+Bal)`,
  typeMode: "DEBIT",
  dateFormats: ["dd-MM-yyyy HH:mm:ss", "dd-MM-yy HH:mm:ss", "dd-MM-yyyy", "dd-MM-yy"],
};

/**
 * Kotak IMPS credit: "Rs.1,000.00 credited to Kotak Bank A/c XX1234 on 02-07-2026
 * linked to mobile xxxxx1234. Ref No 123456789012"
 */
export const KOTAK_IMPS_CREDIT_RULE: SeedRule = {
  id: "kotak-imps-credit-v1",
  label: "Kotak IMPS credit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Rs\\.?\\s*(?<amount>${AMT})\\s+credited to Kotak Bank A\\/c\\s+[Xx*]*(?<last4>\\d{4})\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2,4})\\s+linked to mobile\\s+(?<merchant>[Xx*\\d]+)\\.?\\s*Ref(?:\\s+No)?\\.?\\s*(?<ref>\\d+)`,
  typeMode: "CREDIT",
  dateFormats: ["dd-MM-yy", "dd-MM-yyyy"],
};

const KOTAK_RULES: SeedRule[] = [
  KOTAK_UPI_DEBIT_RULE,
  KOTAK_UPI_CREDIT_RULE,
  KOTAK_CARD_SPEND_RULE,
  KOTAK_UPI_DEBIT_SHORT_RULE,
  KOTAK_DEBIT_CARD_SPEND_TXN_RULE,
  KOTAK_DEBIT_CARD_SPEND_RULE,
  KOTAK_ATM_WITHDRAWAL_RULE,
  KOTAK_IMPS_CREDIT_RULE,
];

/**
 * Retrofits the Kotak Bank sender + parsing rules onto an existing install.
 * Idempotent via FLAG; the allowlist insert also uses OR IGNORE against the
 * pattern's own UNIQUE index as a second guard.
 */
export async function seedKotakBank(db: SQLiteDatabase): Promise<void> {
  const done = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM app_kv WHERE key = ?",
    [FLAG]
  );
  if (done) return;

  await db.runAsync(
    "INSERT OR IGNORE INTO sender_allowlist (id, pattern, label, enabled) VALUES (?, ?, ?, 1)",
    [newId(), SENDER_PATTERN, "Kotak Bank"]
  );

  let priority = 100;
  for (const r of KOTAK_RULES) {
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

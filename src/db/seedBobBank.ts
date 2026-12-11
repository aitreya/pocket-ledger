import type { SQLiteDatabase } from "expo-sqlite";
import { newId } from "@/lib/id";
import type { SeedRule } from "./seedParsingRules";

/**
 * One-shot flag (see seedYesBankRcs / seedSbiBank) so this also retrofits
 * installs whose sender_allowlist/parsing_rules tables are already
 * non-empty — the seedV2 / seedParsingRules "only when empty" guards would
 * otherwise skip them forever.
 */
const FLAG = "seed:bobBank:done";

const AMT = "[\\d,]+(?:\\.\\d+)?";

/**
 * Bank of Baroda's `canHandle()` (ground-truth Kotlin) accepts senders
 * containing "BOB", "BARODA", "BOBSMS", "BOBTXN", "BOBCRD", the exact IDs
 * "BOB"/"BANKOFBARODA", and several DLT `XX-BOBSMS-X` / `XX-BOBTXN-X` /
 * `XX-BOB-X` / `XX-BOBCRD-X` header shapes. Every "BOBSMS"/"BOBTXN"/"BOBCRD"
 * substring already contains the literal "BOB", but "BANKOFBARODA" does not
 * contain "BOB" — it only matches via the separate "BARODA" substring check —
 * so a faithful (superset-free) port needs both `*BOB*` and `*BARODA*`.
 */
const SENDER_PATTERN = "*BOB*|*BARODA*";

/**
 * sender_allowlist rows are matched by prefilter.ts's patternToRegex, which
 * (unlike ruleEngine's compileSenderPattern) does NOT split on "|" — a single
 * row containing a literal "|" would require that character in the sender
 * text and never match. Insert both alternatives as separate rows instead.
 */
const SENDER_ALLOWLIST_PATTERNS = ["*BOB*", "*BARODA*"];

/**
 * BoB UPI/fund debit: "Rs.500.00 Dr. from A/c XXXXXX1234 and Cr. to
 * johnpay@ybl Ref:521123456789. Avl Bal Rs.5,000.00-Bank of Baroda". Ground
 * truth composes this from separate `extractAmount` ("Rs ... Dr. from"),
 * `extractAccountLast4` ("A/c ([X.*\d]+)"), `extractMerchant` (the VPA in
 * "Cr. to name@bank", name taken before the "@"), and `extractReference`
 * ("Ref:(\d+)") methods; merged here into one pattern.
 */
export const BOB_UPI_DEBIT_RULE: SeedRule = {
  id: "bob-upi-debit-v1",
  label: "BoB UPI/fund debit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Rs\\.?\\s*(?<amount>${AMT})\\s+Dr\\.?\\s+from\\s+A\\/[Cc]\\s+(?<last4>[Xx.*\\d]+)\\s+and\\s+Cr\\.?\\s+to\\s+(?<merchant>[^\\s@]+)@[^\\s.]+\\s+Ref:(?<ref>\\d+)`,
  typeMode: "DEBIT",
};

/**
 * BoB UPI/account credit: "Rs.1,000.00 Credited to your A/c XXXXXX1234
 * towards UPI Ref No 510123456789. Avl Bal Rs.6,000.00-Bank of Baroda".
 * Ground truth's `extractMerchant` has no capture group for this shape — it
 * returns the literal constant "UPI Credit" whenever the body contains both
 * "UPI" and "credited" — so this rule uses `merchantConst` instead of a
 * `merchant` group, same pattern as `icici-cc-payment-received-v1`.
 */
export const BOB_UPI_CREDIT_RULE: SeedRule = {
  id: "bob-upi-credit-v1",
  label: "BoB UPI/account credit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Rs\\.?\\s*(?<amount>${AMT})\\s+Credited\\s+to\\s+(?:your\\s+)?A\\/[Cc]\\s+(?<last4>[Xx.*\\d]+)\\s+towards\\s+UPI\\s+Ref\\s+No\\s+(?<ref>\\d+)`,
  typeMode: "CREDIT",
  merchantConst: "UPI CREDIT",
};

/**
 * BOBCARD (credit card) spend: "ALERT: INR 1,500.00 is spent on your BOBCARD
 * ending 4321 at AMAZON on 05-Jul-26. Avl Lmt: INR 45,000.00 ...". Merges the
 * `alertSpentPattern` amount capture with the `bobCardPattern` last4 capture;
 * ground truth has no merchant regex for this shape (falls through to the
 * base-class fallback), so the "at MERCHANT on" span here is a reasonable
 * reconstruction of BoB's real alert wording. Kotlin's `extractTransactionType`
 * labels BOBCARD spend TransactionType.CREDIT (a "credit card" naming quirk in
 * the old codebase, not a cash-flow direction), but per this app's
 * DEBIT/CREDIT ledger convention (money leaving the account) it's a DEBIT —
 * matching how hdfc-card-spent-v1 / icici-card-spent-v1 / sbi-credit-card-spend-v1
 * already treat card spend.
 */
export const BOB_CARD_SPEND_RULE: SeedRule = {
  id: "bob-card-spend-v1",
  label: "BoB BOBCARD spend",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `ALERT:\\s*INR\\s*(?<amount>${AMT})\\s+is\\s+spent\\s+on\\s+your\\s+BOBCARD\\s+ending\\s+(?<last4>\\d{4})\\s+at\\s+(?<merchant>.+?)\\s+on\\s+\\d{2}-[A-Za-z]{3}-\\d{2,4}`,
  typeMode: "DEBIT",
};

/**
 * BoB named-payee transfer (NEFT/RTGS-style, no VPA): "Rs.2,000.00 transferred
 * from A/c XXXXXX1234 to:John Doe. Total Bal:Rs.10,000.00-Bank of Baroda".
 * Merges `transferPattern` (amount) with `transferToPattern` (merchant up to
 * the literal " Total Bal" or end/period, per ground truth's explicit cleanup
 * split) and the shared `A/[Cc]` last4 capture.
 */
export const BOB_TRANSFER_DEBIT_RULE: SeedRule = {
  id: "bob-transfer-debit-v1",
  label: "BoB named-payee transfer",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Rs\\.?\\s*(?<amount>${AMT})\\s+transferred\\s+from\\s+A\\/[Cc]\\s+(?<last4>[Xx.*\\d]+)\\s+to:\\s*(?<merchant>[^.]+?)(?:\\s+Total\\s+Bal|\\.|$)`,
  typeMode: "DEBIT",
};

/**
 * BoB cash deposit: "Rs.5,000.00 deposited in cash in A/c XXXXXX1234. Avl Bal
 * Rs.15,000.00-Bank of Baroda". Ground truth's `extractMerchant` returns the
 * literal constant "Cash Deposit" for this shape (no capture group), so this
 * rule uses `merchantConst` like the UPI-credit rule above.
 */
export const BOB_CASH_DEPOSIT_RULE: SeedRule = {
  id: "bob-cash-deposit-v1",
  label: "BoB cash deposit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Rs\\.?\\s*(?<amount>${AMT})\\s+deposited\\s+in\\s+cash\\s+in\\s+A\\/[Cc]\\s+(?<last4>[Xx.*\\d]+)`,
  typeMode: "CREDIT",
  merchantConst: "CASH DEPOSIT",
};

/**
 * BoB IMPS credit with payee name: "Dear Customer, Rs.5,000.00 Credited to your A/c XXXXXX1234
 * towards IMPS/518212345678 by John Doe. Avl Bal Rs.15,000.00-Bank of Baroda".
 */
export const BOB_IMPS_CREDIT_PAYEE_RULE: SeedRule = {
  id: "bob-imps-credit-payee-v1",
  label: "BoB IMPS credit with payee",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Rs\\.?\\s*(?<amount>${AMT})\\s+Credited\\s+to\\s+(?:your\\s+)?A\\/[Cc]\\s+(?<last4>[Xx.*\\d]+)\\s+towards\\s+IMPS\\/(?<ref>\\d+)\\s+by\\s+(?<merchant>[^.]+?)(?:\\s+Total\\s+Bal|\\.|$)`,
  typeMode: "CREDIT",
};

/**
 * BoB IMPS credit generic: "Dear Customer, Rs.5,000.00 Credited to your A/c XXXXXX1234
 * towards IMPS/518212345678. Avl Bal Rs.15,000.00-Bank of Baroda".
 */
export const BOB_IMPS_CREDIT_RULE: SeedRule = {
  id: "bob-imps-credit-v1",
  label: "BoB IMPS credit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Rs\\.?\\s*(?<amount>${AMT})\\s+Credited\\s+to\\s+(?:your\\s+)?A\\/[Cc]\\s+(?<last4>[Xx.*\\d]+)\\s+towards\\s+IMPS\\/(?<ref>\\d+)`,
  typeMode: "CREDIT",
  merchantConst: "IMPS TRANSFER",
};

/**
 * BoB IMPS debit: "Dear Customer, Rs.5,000.00 Dr. from A/c XXXXXX1234
 * towards IMPS/518212345678. Avl Bal Rs.15,000.00-Bank of Baroda".
 */
export const BOB_IMPS_DEBIT_RULE: SeedRule = {
  id: "bob-imps-debit-v1",
  label: "BoB IMPS debit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Rs\\.?\\s*(?<amount>${AMT})\\s+Dr\\.?\\s+from\\s+A\\/[Cc]\\s+(?<last4>[Xx.*\\d]+)\\s+towards\\s+IMPS\\/(?<ref>\\d+)`,
  typeMode: "DEBIT",
  merchantConst: "IMPS TRANSFER",
};

/**
 * BoB account credit from UPI using "credited with INR" phrasing: "Dear Customer, your A/c XXXXXX1234
 * has been credited with INR 1,000.00 on 05-Jul-26 towards UPI Ref No 510123456789. Avl Bal Rs.6,000.00".
 */
export const BOB_CREDIT_INR_UPI_RULE: SeedRule = {
  id: "bob-credit-inr-upi-v1",
  label: "BoB UPI credited with INR",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `A\\/[Cc]\\s+(?<last4>[Xx.*\\d]+)\\s+(?:is|has\\s+been)?\\s*credited\\s+with\\s+INR\\s*(?<amount>${AMT}).*?towards\\s+UPI\\s+Ref\\s+No\\s+(?<ref>\\d+)`,
  typeMode: "CREDIT",
  merchantConst: "UPI CREDIT",
};

/**
 * BoB account credit generic using "credited with INR" phrasing: "Dear Customer, your A/c XXXXXX1234
 * is credited with INR 70.00 on 05-Jul-26. Avl Bal Rs.5,000.00".
 */
export const BOB_CREDIT_INR_GENERIC_RULE: SeedRule = {
  id: "bob-credit-inr-generic-v1",
  label: "BoB credited with INR",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `A\\/[Cc]\\s+(?<last4>[Xx.*\\d]+)\\s+(?:is|has\\s+been)?\\s*credited\\s+with\\s+INR\\s*(?<amount>${AMT})`,
  typeMode: "CREDIT",
};

/**
 * BoB generic account credit: "Dear Customer, Rs.1,000.00 Credited to your A/c XXXXXX1234
 * on 05-Jul-26. Avl Bal Rs.6,000.00-Bank of Baroda".
 */
export const BOB_GENERIC_CREDIT_RULE: SeedRule = {
  id: "bob-generic-credit-v1",
  label: "BoB account credit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Rs\\.?\\s*(?<amount>${AMT})\\s+Credited\\s+to\\s+(?:your\\s+)?A\\/[Cc]\\s+(?<last4>[Xx.*\\d]+)`,
  typeMode: "CREDIT",
};

/**
 * BoB credit card spend alternative pattern: "INR 1,500.00 spent on your BOBCARD
 * ending 4321 at AMAZON on 05-Jul-26. Avl Lmt: INR 45,000.00 ...".
 */
export const BOB_CARD_SPEND_ALT_RULE: SeedRule = {
  id: "bob-card-spend-alt-v1",
  label: "BoB credit-card spend alternative",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `(?:INR|Rs\\.?)\\s*(?<amount>${AMT})\\s+spent\\s+on\\s+your\\s+BOBCARD\\s+ending\\s+(?<last4>\\d{4})\\s+at\\s+(?<merchant>.+?)(?:\\s+on|\\.|$)`,
  typeMode: "DEBIT",
};

export const BOB_BANK_RULES: SeedRule[] = [
  BOB_UPI_DEBIT_RULE,
  BOB_UPI_CREDIT_RULE,
  BOB_CARD_SPEND_RULE,
  BOB_TRANSFER_DEBIT_RULE,
  BOB_CASH_DEPOSIT_RULE,
  BOB_IMPS_CREDIT_PAYEE_RULE,
  BOB_IMPS_CREDIT_RULE,
  BOB_IMPS_DEBIT_RULE,
  BOB_CREDIT_INR_UPI_RULE,
  BOB_CREDIT_INR_GENERIC_RULE,
  BOB_GENERIC_CREDIT_RULE,
  BOB_CARD_SPEND_ALT_RULE,
];

/**
 * Retrofits the Bank of Baroda sender + parsing rules onto an existing
 * install. Idempotent via FLAG; the allowlist insert also uses OR IGNORE
 * against the pattern's own UNIQUE index as a second guard.
 */
export async function seedBobBank(db: SQLiteDatabase): Promise<void> {
  const done = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM app_kv WHERE key = ?",
    [FLAG]
  );
  if (done) return;

  for (const pattern of SENDER_ALLOWLIST_PATTERNS) {
    await db.runAsync(
      "INSERT OR IGNORE INTO sender_allowlist (id, pattern, label, enabled) VALUES (?, ?, ?, 1)",
      [newId(), pattern, "Bank of Baroda"]
    );
  }

  let priority = 100;
  for (const r of BOB_BANK_RULES) {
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

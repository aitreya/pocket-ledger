import type { SQLiteDatabase } from "expo-sqlite";
import { newId } from "@/lib/id";
import type { SeedRule } from "./seedParsingRules";

/**
 * One-shot flag (see seedYesBankRcs) so this also retrofits installs whose
 * sender_allowlist/parsing_rules tables are already non-empty — the seedV2 /
 * seedParsingRules "only when empty" guards would otherwise skip them forever.
 */
const FLAG = "seed:federalBank:done";

const AMT = "[\\d,]+(?:\\.\\d+)?";

/**
 * Federal Bank's Kotlin `canHandle()` accepts any sender that merely
 * *contains* FEDBNK, FEDERAL, FEDFIB, or FEDSCP (DLT headers like
 * AD-FEDBNK-S, JM-FEDSCP-S, XX-FedFiB-T/-P/-G, or the legacy bare XX-FEDBNK),
 * plus a handful of anchored regexes that are all subsets of those substrings.
 * A `*TOKEN*` glob per token reproduces the substring check without having to
 * special-case every anchored variant.
 */
const SENDER_PATTERNS = ["*FEDBNK*", "*FEDERAL*", "*FEDFIB*", "*FEDSCP*"];
const SENDER_PATTERN = SENDER_PATTERNS.join("|");

/**
 * Federal Bank's Kotlin parser extracts amount / merchant / last4 / date via
 * separate small regexes tried in sequence (extractAmount / extractMerchant /
 * extractAccountLast4), not one combined pattern. Each rule below merges that
 * per-field logic for one real message shape into a single named-group regex.
 */

/**
 * UPI debit: "Rs 34.51 debited via UPI on 08-05-2025 13:48:03 to VPA
 * merchant@ybl from A/c XX1234.Ref No 401234567890" (doc-comment example in
 * the .kt, extended with the account + ref suffix Federal Bank appends).
 */
export const FEDERAL_UPI_DEBIT_RULE: SeedRule = {
  id: "federal-upi-debit-v1",
  label: "Federal Bank UPI debit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Rs\\.?\\s*(?<amount>${AMT})\\s+debited via UPI on\\s+(?<date>\\d{2}-\\d{2}-\\d{4}\\s+\\d{2}:\\d{2}:\\d{2})\\s+to VPA\\s+(?<merchant>\\S+?)\\s+from A\\/c\\s+(?<last4>[Xx*\\d]+)[.,]?\\s*Ref No\\s*(?<ref>\\d+)`,
  typeMode: "DEBIT",
  dateFormats: ["dd-MM-yyyy HH:mm:ss"],
};

/**
 * UPI credit: "Rs 500.00 credited to your A/c XX1234 via UPI on 07-07-2026
 * 10:15:00 from VPA sender@ybl.Ref No 501234567891" — mirrors the debit
 * shape's amount/VPA/A-c/Ref pieces (extractAmount's "credited" pattern +
 * extractMerchant's VPA + extractAccountLast4's A/c pattern).
 */
export const FEDERAL_UPI_CREDIT_RULE: SeedRule = {
  id: "federal-upi-credit-v1",
  label: "Federal Bank UPI credit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Rs\\.?\\s*(?<amount>${AMT})\\s+credited to (?:your )?A\\/c\\s+(?<last4>[Xx*\\d]+)\\s+via UPI on\\s+(?<date>\\d{2}-\\d{2}-\\d{4}\\s+\\d{2}:\\d{2}:\\d{2})\\s+from VPA\\s+(?<merchant>\\S+?)[.,]?\\s*Ref No\\s*(?<ref>\\d+)`,
  typeMode: "CREDIT",
  dateFormats: ["dd-MM-yyyy HH:mm:ss"],
};

/**
 * Card spend (e.g. the Scapia co-brand credit card): "INR 882.00 spent on
 * your Federal Bank Credit Card XX9747 at AMAZON RETAIL on 07-07-2026.Avl
 * limit INR 50,000.00" — merges extractAmount's "INR X spent" pattern,
 * extractMerchant's "at X on \d" credit-card pattern, and
 * extractAccountLast4's "card XX**1234" pattern.
 */
export const FEDERAL_CARD_SPEND_RULE: SeedRule = {
  id: "federal-card-spend-v1",
  label: "Federal Bank card spend",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `INR\\s+(?<amount>${AMT})\\s+spent on your Federal Bank (?:Credit|Debit) Card\\s+XX\\*{0,2}(?<last4>\\d{4})\\s+at\\s+(?<merchant>.+?)\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{4})`,
  typeMode: "DEBIT",
  dateFormats: ["dd-MM-yyyy"],
};

/**
 * ATM withdrawal: "Rs 5000.00 withdrawn from A/c XX5678 through ATM on
 * 07-07-2026 14:30:00.Avl Bal Rs 15000.00" — extractMerchant's Priority-0
 * "withdrawn" check always returns the constant "Cash Withdrawal" rather than
 * parsing a merchant name, so this rule has no `merchant` group.
 */
export const FEDERAL_ATM_WITHDRAWAL_RULE: SeedRule = {
  id: "federal-atm-withdrawal-v1",
  label: "Federal Bank ATM withdrawal",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Rs\\.?\\s*(?<amount>${AMT})\\s+withdrawn (?:from|using)\\s+A\\/c\\s+(?<last4>[Xx*\\d]+)\\s+(?:through|at|via)\\s+ATM\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{4}\\s+\\d{2}:\\d{2}:\\d{2})`,
  typeMode: "DEBIT",
  merchantConst: "Cash Withdrawal",
  dateFormats: ["dd-MM-yyyy HH:mm:ss"],
};

/**
 * IMPS credit: "Rs 10000.00 credited to your A/c XX1234 via IMPS on
 * 07-07-2026 from ABC ENTERPRISES.Ref No 601234567890" — extractMerchant's
 * Priority-2 check ("credited to your A/c" + "via IMPS") returns the
 * constant "IMPS Credit" rather than parsing the sender name.
 */
export const FEDERAL_IMPS_CREDIT_RULE: SeedRule = {
  id: "federal-imps-credit-v1",
  label: "Federal Bank IMPS credit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Rs\\.?\\s*(?<amount>${AMT})\\s+credited to your A\\/c\\s+(?<last4>[Xx*\\d]+)\\s+via IMPS on\\s+(?<date>\\d{2}-\\d{2}-\\d{4})`,
  typeMode: "CREDIT",
  merchantConst: "IMPS Credit",
  dateFormats: ["dd-MM-yyyy"],
};

export const FEDERAL_CARD_SPEND_RUPEE_RULE: SeedRule = {
  id: "federal-card-spend-rupee-v1",
  label: "Federal Bank card spend (rupee)",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `₹\\s*(?<amount>${AMT})\\s+spent on your Federal Bank (?:Credit|Debit) Card\\s+XX\\*{0,2}(?<last4>\\d{4})\\s+at\\s+(?<merchant>.+?)\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{4})`,
  typeMode: "DEBIT",
  dateFormats: ["dd-MM-yyyy"],
};

export const FEDERAL_CARD_SPEND_SCAPIA_RULE: SeedRule = {
  id: "federal-card-spend-scapia-v1",
  label: "Federal Bank Scapia card spend",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `₹\\s*(?<amount>${AMT})\\s+spent\\s+at\\s+(?<merchant>.+?)\\s+on\\s+your\\s+Federal\\s+Bank\\s+(?:Credit|Debit)\\s+Card\\s+XX\\*{0,2}(?<last4>\\d{4})\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{4})`,
  typeMode: "DEBIT",
  dateFormats: ["dd-MM-yyyy"],
};

export const FEDERAL_UPI_SENT_RULE: SeedRule = {
  id: "federal-upi-sent-v1",
  label: "Federal Bank UPI sent",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Rs\\.?\\s*(?<amount>${AMT})\\s+sent via UPI on\\s+(?<date>\\d{2}-\\d{2}-\\d{4}\\s+\\d{2}:\\d{2}:\\d{2})\\s+to VPA\\s+(?<merchant>\\S+?)\\s+from A\\/c\\s+(?<last4>[Xx*\\d]+)[.,]?\\s*Ref No\\s*(?<ref>\\d+)`,
  typeMode: "DEBIT",
  dateFormats: ["dd-MM-yyyy HH:mm:ss"],
};

export const FEDERAL_RECEIVED_INR_RULE: SeedRule = {
  id: "federal-received-inr-v1",
  label: "Federal Bank received INR",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `you've received INR\\s+(?<amount>${AMT})\\s+(?:in|to) your (?:A\\/c|Account)\\s+(?<last4>[Xx*\\d]+)\\.?\\s*It was sent by\\s+(?<merchant>(?:(?!\\s+on\\b)[^.])+)(?:\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{4}))?`,
  typeMode: "CREDIT",
  dateFormats: ["dd-MM-yyyy"],
};

export const FEDERAL_RECEIVED_FROM_AC_RULE: SeedRule = {
  id: "federal-received-from-ac-v1",
  label: "Federal Bank received from A/c",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `^(?<merchant>[A-Za-z0-9\\s]+?)\\s+has\\s+received\\s+Rs\\.?\\s*(?<amount>${AMT})\\s+from\\s+your\\s+A\\/c\\s+(?<last4>[Xx*\\d]+)(?:\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{4}))?(?:\\.?\\s*Ref(?: No)?\\s*(?<ref>\\d+))?`,
  typeMode: "DEBIT",
  dateFormats: ["dd-MM-yyyy"],
};

export const FEDERAL_EMANDATE_PAYMENT_RULE: SeedRule = {
  id: "federal-emandate-payment-v1",
  label: "Federal Bank e-mandate payment",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Payment of Rs\\.?\\s*(?<amount>${AMT})\\s+for\\s+(?<merchant>.+?)\\s+via\\s+e-mandate\\s+processed successfully(?:\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{4}))?\\s+on\\s+(?:Federal\\s+Bank\\s+)?(?:Debit|Credit)\\s+Card\\s+(?<last4>\\d{4})`,
  typeMode: "DEBIT",
  dateFormats: ["dd-MM-yyyy"],
};

export const FEDERAL_GENERAL_CREDIT_RULE: SeedRule = {
  id: "federal-general-credit-v1",
  label: "Federal Bank general credit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Rs\\.?\\s*(?<amount>${AMT})\\s+credited to(?: your)? A\\/c\\s+(?<last4>[Xx*\\d]+)\\s+from\\s+(?<merchant>(?:(?!\\s+on\\b|\\s*Ref\\b)[^.])+)(?:\\.?\\s*Ref No\\s*(?<ref>\\d+))?(?:\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{4}))?`,
  typeMode: "CREDIT",
  dateFormats: ["dd-MM-yyyy"],
};

export const FEDERAL_GENERAL_DEBIT_RULE: SeedRule = {
  id: "federal-general-debit-v1",
  label: "Federal Bank general debit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Rs\\.?\\s*(?<amount>${AMT})\\s+debited from (?:your )?A\\/c\\s+(?<last4>[Xx*\\d]+)\\s+to\\s+(?<merchant>(?:(?!\\s+on\\b|\\s*Ref\\b)[^.])+)(?:\\.?\\s*Ref No\\s*(?<ref>\\d+))?(?:\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{4}))?`,
  typeMode: "DEBIT",
  dateFormats: ["dd-MM-yyyy"],
};

export const FEDERAL_BANK_RULES: SeedRule[] = [
  FEDERAL_UPI_DEBIT_RULE,
  FEDERAL_UPI_CREDIT_RULE,
  FEDERAL_CARD_SPEND_RULE,
  FEDERAL_ATM_WITHDRAWAL_RULE,
  FEDERAL_IMPS_CREDIT_RULE,
  FEDERAL_CARD_SPEND_RUPEE_RULE,
  FEDERAL_CARD_SPEND_SCAPIA_RULE,
  FEDERAL_UPI_SENT_RULE,
  FEDERAL_RECEIVED_INR_RULE,
  FEDERAL_RECEIVED_FROM_AC_RULE,
  FEDERAL_EMANDATE_PAYMENT_RULE,
  FEDERAL_GENERAL_CREDIT_RULE,
  FEDERAL_GENERAL_DEBIT_RULE,
];

/**
 * Retrofits the Federal Bank senders + parsing rules onto an existing
 * install. Idempotent via FLAG; the allowlist inserts also use OR IGNORE
 * against each pattern's own UNIQUE index as a second guard.
 */
export async function seedFederalBank(db: SQLiteDatabase): Promise<void> {
  const done = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM app_kv WHERE key = ?",
    [FLAG]
  );
  if (done) return;

  for (const pattern of SENDER_PATTERNS) {
    await db.runAsync(
      "INSERT OR IGNORE INTO sender_allowlist (id, pattern, label, enabled) VALUES (?, ?, ?, 1)",
      [newId(), pattern, "Federal Bank"]
    );
  }

  let priority = 100;
  for (const r of FEDERAL_BANK_RULES) {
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

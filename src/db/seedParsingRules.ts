import type { SQLiteDatabase } from "expo-sqlite";
import type { TxTypeMode } from "@/types";

/** Compile-ready seed shape (matches the engine's RuleSpec + a stable id). */
export interface SeedRule {
  id: string;
  label: string;
  senderPattern: string | null;
  bodyPattern: string;
  flags?: string;
  typeMode: TxTypeMode;
  merchantConst?: string | null;
  dateFormats?: string[];
}

const AMT = "[\\d,]+(?:\\.\\d+)?";

/**
 * The previously hard-coded bank rules, now as data. Named groups (amount /
 * merchant / last4 / date / ref) are mapped + normalized by the rule engine.
 * IDs are stable so the golden-corpus tests keep pinning specific rules.
 */
export const SEED_PARSING_RULES: SeedRule[] = [
  // --- HDFC --------------------------------------------------------------
  {
    id: "hdfc-card-spent-v1",
    label: "HDFC card spend",
    senderPattern: "*HDFCBK",
    bodyPattern: `Spent Rs\\.?\\s*(?<amount>${AMT})\\s+(?:On|From)\\s+HDFC Bank Card\\s+(?<last4>x?\\d+)\\s+At\\s+(?<merchant>.+?)\\s+On\\s+(?<date>\\d{4}-\\d{2}-\\d{2}:\\d{2}:\\d{2}:\\d{2})`,
    typeMode: "DEBIT",
    dateFormats: ["yyyy-MM-dd:HH:mm:ss"],
  },
  {
    id: "hdfc-card-nootp-v1",
    label: "HDFC card (no OTP/PIN)",
    senderPattern: "*HDFCBK",
    bodyPattern: `Rs\\.?\\s*(?<amount>${AMT})\\s+without OTP\\/PIN\\s+HDFC Bank Card\\s+(?<last4>x?\\d+)\\s+At\\s+(?<merchant>.+?)\\s+On\\s+(?<date>\\d{4}-\\d{2}-\\d{2}:\\d{2}:\\d{2}:\\d{2})`,
    typeMode: "DEBIT",
    dateFormats: ["yyyy-MM-dd:HH:mm:ss"],
  },
  {
    id: "hdfc-upi-sent-v1",
    label: "HDFC UPI sent",
    senderPattern: "*HDFCBK",
    bodyPattern: `Sent Rs\\.?\\s*(?<amount>${AMT})\\s+From HDFC Bank A\\/[Cc]\\s+(?<last4>[*x]?\\d+)\\s+To\\s+(?<merchant>.+?)\\s+On\\s+(?<date>\\d{2}\\/\\d{2}\\/\\d{2})\\s+Ref\\s+(?<ref>\\d+)`,
    flags: "is",
    typeMode: "DEBIT",
    dateFormats: ["dd/MM/yy"],
  },
  {
    id: "hdfc-credit-vpa-v1",
    label: "HDFC UPI credit",
    senderPattern: "*HDFCBK",
    bodyPattern: `Rs\\.?\\s*(?<amount>${AMT})\\s+credited to HDFC Bank A\\/c\\s+(?<last4>[Xx]*\\d+)\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2})\\s+from VPA\\s+(?<merchant>\\S+)\\s*\\(UPI\\s+(?<ref>\\d+)\\)`,
    typeMode: "CREDIT",
    dateFormats: ["dd-MM-yy"],
  },
  {
    id: "hdfc-cc-payment-received-v1",
    label: "HDFC credit-card payment",
    senderPattern: "*HDFCBK",
    bodyPattern: `PAYMENT OF Rs\\.?\\s*(?<amount>${AMT})\\s+RECEIVED TOWARDS YOUR CREDIT CARD ENDING WITH\\s+(?<last4>\\d+)\\s+ON\\s+(?<date>\\d{1,2}-\\d{1,2}-\\d{4})`,
    typeMode: "CREDIT",
    merchantConst: "HDFC CREDIT CARD PAYMENT",
    dateFormats: ["d-M-yyyy"],
  },
  {
    // Ground truth: HDFCBankParser.kt SIMPLE_SALARY_PATTERN ("SALARY[- ](...)"),
    // gated on the message containing both "SALARY" and "deposited". Must be
    // tried before hdfc-neft-rtgs-credit-v1 since a salary credit also matches
    // that rule's generic "NEFT Cr-IFSC-Name-" shape.
    id: "hdfc-salary-credit-v1",
    label: "HDFC salary credit",
    senderPattern: "*HDFCBK",
    bodyPattern: `Rs\\.?\\s*(?<amount>${AMT})\\s+deposited in HDFC Bank A\\/c\\s+(?:XX+)?(?<last4>\\d{3,6}).*?SALARY[- ](?<merchant>[^.\\n]+?)(?:\\s+Info|\\.|$)`,
    flags: "is",
    typeMode: "CREDIT",
  },
  {
    // Ground truth: HDFCBankParser.kt extractMerchant Pattern 0 (NEFT/RTGS —
    // "NEFT Cr-IFSCCODE-COMPANY NAME-...") + CompiledPatterns.HDFC.ACCOUNT_DEPOSITED.
    id: "hdfc-neft-rtgs-credit-v1",
    label: "HDFC NEFT/RTGS credit",
    senderPattern: "*HDFCBK",
    bodyPattern: `Rs\\.?\\s*(?<amount>${AMT})\\s+deposited in HDFC Bank A\\/c\\s+(?:XX+)?(?<last4>\\d{3,6}).*?for\\s+(?:NEFT|RTGS)\\s+Cr-[A-Z]{4}0[A-Z0-9]{6}-(?<merchant>[^-\\n]+?)-`,
    flags: "is",
    typeMode: "CREDIT",
  },
  {
    // Ground truth: HDFCBankParser.kt extractMerchant's ATM branch ("withdrawn"
    // + "At LOCATION On <date>"), reusing the same card/date shape as
    // hdfc-card-spent-v1 (the one confirmed-real message family for this bank).
    id: "hdfc-atm-withdrawal-v1",
    label: "HDFC ATM withdrawal",
    senderPattern: "*HDFCBK",
    bodyPattern: `Rs\\.?\\s*(?<amount>${AMT})\\s+withdrawn\\s+From HDFC Bank Card\\s+(?<last4>x?\\d+)\\s+At\\s+(?<merchant>.+?)\\s+On\\s+(?<date>\\d{4}-\\d{2}-\\d{2}:\\d{2}:\\d{2}:\\d{2})`,
    typeMode: "DEBIT",
    dateFormats: ["yyyy-MM-dd:HH:mm:ss"],
  },
  {
    // Ground truth: HDFCBankParser.kt SPENT_PATTERN ("spent on Card" + "at X on
    // DD") — a distinct wording from the "Spent Rs.X On/From HDFC Bank Card"
    // shape already covered by hdfc-card-spent-v1.
    id: "hdfc-card-spent-v2",
    label: "HDFC card spend (spent on Card)",
    senderPattern: "*HDFCBK",
    bodyPattern: `Rs\\.?\\s*(?<amount>${AMT})\\s+spent on Card\\s+(?:XX)?(?<last4>\\d{4})\\s+at\\s+(?<merchant>[^.\\n]+?)\\s+on\\s+(?<date>\\d{2}-[A-Za-z]{3}-\\d{2,4})`,
    typeMode: "DEBIT",
    dateFormats: ["dd-MMM-yy", "dd-MMM-yyyy"],
  },
  {
    // Ground truth: HDFCBankParser.kt VPA_WITH_NAME/VPA_PATTERN merchant
    // extraction applies to VPA messages regardless of credit/debit direction;
    // this is the debit mirror of the already-confirmed hdfc-credit-vpa-v1.
    id: "hdfc-upi-debit-vpa-v1",
    label: "HDFC UPI debit (VPA)",
    senderPattern: "*HDFCBK",
    bodyPattern: `Rs\\.?\\s*(?<amount>${AMT})\\s+debited from HDFC Bank A\\/c\\s+(?<last4>[Xx]*\\d+)\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2})\\s+to VPA\\s+(?<merchant>\\S+)\\s*\\(UPI\\s+(?<ref>\\d+)\\)`,
    typeMode: "DEBIT",
    dateFormats: ["dd-MM-yy"],
  },
  {
    // Ground truth: HDFCBankParser.kt isTransactionMessage's own comment gives
    // this template verbatim: "Refund initiated: Amt: Rs.X on HDFC Bank Credit
    // Card ####". No merchant extractor exists for this shape in the Kotlin
    // source (falls through to a null base-class fallback), hence merchantConst.
    id: "hdfc-cc-refund-v1",
    label: "HDFC credit card refund",
    senderPattern: "*HDFCBK",
    bodyPattern: `Refund initiated:\\s*Amt:?\\s*Rs\\.?\\s*(?<amount>${AMT})\\s+on\\s+HDFC Bank Credit Card\\s+(?<last4>\\d{4})`,
    typeMode: "CREDIT",
    merchantConst: "HDFC CREDIT CARD REFUND",
  },
  // --- ICICI -------------------------------------------------------------
  {
    id: "icici-card-spent-v1",
    label: "ICICI card spend",
    senderPattern: "*ICICI",
    bodyPattern: `INR\\s+(?<amount>${AMT})\\s+spent using ICICI Bank Card\\s+(?<last4>[Xx]*\\d+)\\s+on\\s+(?<date>\\d{2}-[A-Za-z]{3}-\\d{2})\\s+on\\s+(?<merchant>.+?)\\.\\s*Avl Limit`,
    typeMode: "DEBIT",
    dateFormats: ["dd-MMM-yy"],
  },
  {
    id: "icici-cc-payment-received-v1",
    label: "ICICI credit-card payment",
    senderPattern: "*ICICI",
    bodyPattern: `Payment of Rs\\.?\\s*(?<amount>${AMT})\\s+has been received on your ICICI Bank Credit Card\\s+(?<last4>[Xx]*\\d+)`,
    typeMode: "CREDIT",
    merchantConst: "ICICI CREDIT CARD PAYMENT",
  },
  {
    // Ground truth: ICICIBankParser.kt doc comment — "ICICI Bank Acct XXxxx
    // debited for Rs xxx.00" (UPI) + extractMerchant's "towards X for" pattern.
    id: "icici-upi-debit-v1",
    label: "ICICI UPI debit",
    senderPattern: "*ICICI",
    bodyPattern: `ICICI Bank Acct\\s+(?<last4>[Xx*]*\\d+)\\s+debited for Rs\\.?\\s*(?<amount>${AMT})\\s+towards\\s+(?<merchant>[^.\\n]+?)\\s+for\\s+UPI:(?<ref>\\d+)`,
    typeMode: "DEBIT",
  },
  {
    // Ground truth: ICICIBankParser.kt doc comment — "Acct XXxxx is credited
    // with Rs xxx.00" + extractMerchant's "from X. UPI" pattern.
    id: "icici-upi-credit-v1",
    label: "ICICI UPI credit",
    senderPattern: "*ICICI",
    bodyPattern: `ICICI Bank Acct\\s+(?<last4>[Xx*]*\\d+)\\s+credited with Rs\\.?\\s*(?<amount>${AMT})\\s+from\\s+(?<merchant>[^.\\n]+?)\\.\\s*UPI:(?<ref>\\d+)`,
    typeMode: "CREDIT",
  },
  {
    // Ground truth: ICICIBankParser.kt extractMerchant's "Info BY CASH" branch,
    // which extractTransactionType explicitly maps to INCOME (distinct from the
    // rejected "cash deposit transaction ... has been completed" confirmation
    // SMS, which isTransactionMessage explicitly filters out as a duplicate).
    id: "icici-cash-deposit-v1",
    label: "ICICI cash deposit",
    senderPattern: "*ICICI",
    bodyPattern: `Acct\\s+(?<last4>[Xx*]*\\d+)\\s+credited with Rs\\.?\\s*(?<amount>${AMT})\\s+Info BY CASH`,
    typeMode: "CREDIT",
    merchantConst: "CASH DEPOSIT",
  },
  {
    // Ground truth: ICICIBankParser.kt extractMerchant's "CASH WDL" branch
    // (one of several ATM-withdrawal marker variants the file checks for).
    id: "icici-cash-withdrawal-v1",
    label: "ICICI cash withdrawal",
    senderPattern: "*ICICI",
    bodyPattern: `Acct\\s+(?<last4>[Xx*]*\\d+)\\s+debited with Rs\\.?\\s*(?<amount>${AMT}).*?CASH WDL`,
    flags: "is",
    typeMode: "DEBIT",
    merchantConst: "CASH WITHDRAWAL",
  },
  {
    // Ground truth: ICICIBankParser.kt extractMerchant's salary branch ("Info
    // INF*...*...SAL...") → returns the literal "Salary" label.
    id: "icici-salary-credit-v1",
    label: "ICICI salary credit",
    senderPattern: "*ICICI",
    bodyPattern: `Acct\\s+(?<last4>[Xx*]*\\d+)\\s+credited with Rs\\.?\\s*(?<amount>${AMT}).*?Info\\s+INF\\*[^*]+\\*[^*]*SAL`,
    flags: "is",
    typeMode: "CREDIT",
    merchantConst: "SALARY",
  },
  {
    // Ground truth: ICICIBankParser.kt doc comment lists "AutoPay transactions"
    // as a supported format; extractMerchant's fallback for unrecognized
    // AutoPay services returns the literal "AutoPay Subscription" constant.
    id: "icici-autopay-debit-v1",
    label: "ICICI AutoPay subscription",
    senderPattern: "*ICICI",
    bodyPattern: `(?:Rs\\.?|INR)\\s*(?<amount>${AMT})\\s+debited.*?AutoPay`,
    flags: "is",
    typeMode: "DEBIT",
    merchantConst: "AUTOPAY SUBSCRIPTION",
  },
  // --- slice -------------------------------------------------------------
  {
    id: "slice-upi-sent-v1",
    label: "slice UPI sent",
    senderPattern: "*SLCBNK|*slice|*SLCEIT",
    bodyPattern: `Rs\\.?\\s*(?<amount>${AMT})\\s+sent from a\\/c\\s+(?<last4>[Xx]*\\d+)\\s+on\\s+(?<date>\\d{2}-[A-Za-z]{3}-\\d{2})\\s+to\\s+(?<merchant>.+?)\\s*\\(UPI Ref:\\s*(?<ref>\\d+)\\)`,
    typeMode: "DEBIT",
    dateFormats: ["dd-MMM-yy"],
  },
  {
    id: "slice-cc-spent-v1",
    label: "slice credit-card spend",
    senderPattern: "*SLCBNK|*slice|*SLCEIT",
    bodyPattern: `Rs\\.?\\s*(?<amount>${AMT})\\s+spent on your credit card\\s+(?<last4>[Xx]*\\d+)\\s+at\\s+(?<merchant>.+?)\\s+on\\s+(?<date>\\d{2}-[A-Za-z]{3}-\\d{2})\\s*\\(UPI Ref:\\s*(?<ref>\\d+)\\)`,
    typeMode: "DEBIT",
    dateFormats: ["dd-MMM-yy"],
  },
  {
    // Ground truth: SliceParser.kt extractMerchant comment — "transaction of
    // Rs. 2.07 at FamAppbyTriO from a/c ... is successful" (Slice SFB
    // bank-account card format, distinct from the legacy credit-card wording
    // already covered by slice-cc-spent-v1).
    id: "slice-sfb-card-txn-v1",
    label: "slice SFB card transaction",
    senderPattern: "*SLCBNK|*slice|*SLCEIT",
    bodyPattern: `transaction of Rs\\.?\\s*(?<amount>${AMT})\\s+at\\s+(?<merchant>.+?)\\s+from\\s+a\\/c\\s+(?<last4>[Xx*]*\\d+)\\s+is successful`,
    typeMode: "DEBIT",
  },
  {
    // Ground truth: SliceParser.kt extractMerchant comment — "received in
    // slice A/c ... from NASIMUDDIN ... via UPI (Ref ID: ...)".
    id: "slice-sfb-upi-credit-v1",
    label: "slice SFB UPI credit",
    senderPattern: "*SLCBNK|*slice|*SLCEIT",
    bodyPattern: `Rs\\.?\\s*(?<amount>${AMT})\\s+received in slice A\\/c\\s+(?<last4>[Xx*]*\\d+)\\s+from\\s+(?<merchant>.+?)\\s+via UPI\\s*\\(Ref ID:\\s*(?<ref>\\d+)\\)`,
    typeMode: "CREDIT",
  },
  {
    // Ground truth: SliceParser.kt extractMerchant comment — "paid Rs.1 from
    // slice a/c ... to OpenAI LLC on 25-May-26 via UPI AutoPay".
    id: "slice-autopay-debit-v1",
    label: "slice AutoPay debit",
    senderPattern: "*SLCBNK|*slice|*SLCEIT",
    bodyPattern: `paid Rs\\.?\\s*(?<amount>${AMT})\\s+from slice a\\/c\\s+(?<last4>[Xx*]*\\d+)\\s+to\\s+(?<merchant>.+?)\\s+on\\s+(?<date>\\d{2}-[A-Za-z]{3}-\\d{2})\\s+via UPI AutoPay`,
    typeMode: "DEBIT",
    dateFormats: ["dd-MMM-yy"],
  },
];

/**
 * Seeds the built-in rules on first run. Idempotent (only when the table is
 * empty), so deleting/disabling a seed rule sticks and isn't re-added.
 */
export async function seedParsingRules(db: SQLiteDatabase): Promise<void> {
  const count = await db.getFirstAsync<{ n: number }>(
    "SELECT COUNT(*) AS n FROM parsing_rules"
  );
  if ((count?.n ?? 0) > 0) return;

  const now = Date.now();
  await db.withTransactionAsync(async () => {
    // Higher priority first, preserving the original registry order.
    let priority = SEED_PARSING_RULES.length;
    for (const r of SEED_PARSING_RULES) {
      await db.runAsync(
        `INSERT INTO parsing_rules
           (id, label, sender_pattern, body_pattern, flags, type_mode, merchant_const,
            date_formats, priority, source, enabled, hit_count, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'SEED', 1, 0, ?)`,
        [
          r.id,
          r.label,
          r.senderPattern ?? null,
          r.bodyPattern,
          r.flags ?? "i",
          r.typeMode,
          r.merchantConst ?? null,
          JSON.stringify(r.dateFormats ?? []),
          priority--,
          now,
        ]
      );
    }
  });
}

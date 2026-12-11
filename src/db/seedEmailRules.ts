import { getDb } from "@/db/client";
import type { SeedRule } from "./seedParsingRules";

/**
 * Email parsing rules, one per template in plan/features/email-templates.md
 * (I1 and I1u share a rule). Bodies are matched after HTML → text and
 * `normalizeForMatching`, so slice's label/value rows are separate lines.
 *
 * Not here on purpose: S5, S6 and I3 are transfers between the user's own
 * accounts (card bill payments, atom → savings). They are on the email
 * negative list and never become transactions.
 *
 * Every pattern anchors the amount on the transaction verb, never on the
 * balance/limit sentences that follow ("Avl. Bal. ₹…", "Available Credit
 * Limit … INR …").
 */
export type EmailSeedRule = SeedRule & { channel: "EMAIL" };

const FLAG = "seed:emailRules:v1";

/** Amount: "1,234.56", "199.0", "2500". */
const AMT = String.raw`[\d,]+(?:\.\d+)?`;
/** One label/value row pair as slice renders it after HTML → text. */
const row = (label: string, group: string, value = String.raw`[^\n]+?`) =>
  String.raw`${label}\s*\n\s*(?<${group}>${value})\s*\n`;
/** Up to ~400 chars of anything (bounded so a near-miss can't scan the whole mail). */
const GAP = String.raw`[\s\S]{0,400}?`;

const HDFC = "alerts@hdfcbank.bank.in";
const SLICE = "noreply@slice.bank.in";
const BOB = "no-reply@bankofbaroda.bank.in";
const ICICI = "credit_cards@icici.bank.in|credit_cards@icicibank.com";
const YES = "alerts@yes.bank.in";

const SLICE_DATE = row("Transaction date", "date", String.raw`\d{1,2}-[A-Za-z]{3}-\d{2}`);
const SLICE_RRN = String.raw`RRN\s*\n\s*(?<ref>\d{6,})`;

export const EMAIL_PARSING_RULES: EmailSeedRule[] = [
  // --- HDFC ---------------------------------------------------------------
  {
    id: "email-hdfc-cc-spend-v1",
    label: "HDFC credit card spend (email)",
    senderPattern: HDFC,
    bodyPattern: String.raw`Rs\.?\s*(?<amount>${AMT}) has been debited from your HDFC Bank Credit Card ending (?<last4>\d{4}) towards (?<merchant>[^\n]+?) on (?<date>\d{1,2} [A-Za-z]{3}, \d{4} at \d{2}:\d{2}:\d{2})`,
    typeMode: "DEBIT",
    dateFormats: ["dd MMM, yyyy 'at' HH:mm:ss", "d MMM, yyyy 'at' HH:mm:ss"],
    channel: "EMAIL",
  },
  {
    id: "email-hdfc-cc-spend-old-v1",
    label: "HDFC credit card spend, older format (email)",
    senderPattern: HDFC,
    bodyPattern: String.raw`HDFC Bank Credit Card ending in (?<last4>\d{4})\.?\s*You made a transaction of Rs\.?\s*(?<amount>${AMT}) at (?<merchant>[^\n]+?) on (?<date>\d{2}-\d{2}-\d{4} \d{2}:\d{2}:\d{2})`,
    typeMode: "DEBIT",
    dateFormats: ["dd-MM-yyyy HH:mm:ss"],
    channel: "EMAIL",
  },
  {
    id: "email-hdfc-card-no-otp-v1",
    label: "HDFC card spend without OTP (email)",
    senderPattern: HDFC,
    bodyPattern: String.raw`HDFC Bank Card XX(?<last4>\d{4}) for Rs\.?\s*(?<amount>${AMT}) at (?<merchant>[^\n]+?) on (?<date>\d{2}-\d{2}-\d{4} \d{2}:\d{2}:\d{2})`,
    typeMode: "DEBIT",
    dateFormats: ["dd-MM-yyyy HH:mm:ss"],
    channel: "EMAIL",
  },
  {
    id: "email-hdfc-debit-card-v1",
    label: "HDFC debit card spend (email)",
    senderPattern: HDFC,
    bodyPattern: String.raw`Rs\.?\s*(?<amount>${AMT}) is debited from your HDFC Bank Debit Card ending (?<last4>\d{4}) at (?<merchant>[^\n]+?) on (?<date>\d{1,2} [A-Za-z]{3}, \d{4} at \d{2}:\d{2}:\d{2})`,
    typeMode: "DEBIT",
    dateFormats: ["dd MMM, yyyy 'at' HH:mm:ss", "d MMM, yyyy 'at' HH:mm:ss"],
    channel: "EMAIL",
  },
  {
    // VPA is masked (******1234@upi): the payee is the name in parentheses.
    id: "email-hdfc-upi-debit-v1",
    label: "HDFC UPI debit (email)",
    senderPattern: HDFC,
    bodyPattern: String.raw`Rs\.?\s*(?<amount>${AMT}) is debited from your account ending (?<last4>\d{4}) towards VPA \S+(?: \((?<merchant>[^)\n]+)\))? on (?<date>\d{2}-\d{2}-\d{2,4})\.?\s*UPI transaction reference no\.?:?\s*(?<ref>\d{6,})`,
    typeMode: "DEBIT",
    dateFormats: ["dd-MM-yy", "dd-MM-yyyy"],
    channel: "EMAIL",
  },
  {
    id: "email-hdfc-upi-credit-v1",
    label: "HDFC UPI credit (email)",
    senderPattern: HDFC,
    bodyPattern: String.raw`Rs\.?\s*(?<amount>${AMT}) has been successfully credited to your HDFC Bank account ending in (?<last4>\d{4})${GAP}Date:\s*(?<date>\d{2}-\d{2}-\d{2,4})${GAP}Sender:\s*(?<merchant>[^\n(]+?)\s*(?:\(|\n)${GAP}UPI Reference No\.?:?\s*(?<ref>\d{6,})`,
    typeMode: "CREDIT",
    dateFormats: ["dd-MM-yy", "dd-MM-yyyy"],
    channel: "EMAIL",
  },
  {
    // UMRN identifies the mandate, not the debit, so it isn't captured as ref.
    id: "email-hdfc-mandate-debit-v1",
    label: "HDFC mandate / NACH debit (email)",
    senderPattern: HDFC,
    bodyPattern: String.raw`Rs\.?\s*(?<amount>${AMT})\s+has been debited from HDFC Bank Account Number X*(?<last4>\d{4})\s+towards (?<merchant>[^\n]+?)\s+with UMRN \S+\s+on (?<date>\d{2}-[A-Za-z]{3}-\d{4})`,
    typeMode: "DEBIT",
    dateFormats: ["dd-MMM-yyyy"],
    channel: "EMAIL",
  },
  {
    // "…via Cash Deposit Machine" names the channel; other channels fall back
    // to the constant.
    id: "email-hdfc-account-credit-v1",
    label: "HDFC account credit (email)",
    senderPattern: HDFC,
    bodyPattern: String.raw`Your account XX(?<last4>\d{4}) is credited with INR (?<amount>${AMT}) on (?<date>\d{2}\/\d{2}\/\d{2} at \d{2}:\d{2}:\d{2})(?:[^\n]*?\bvia (?<merchant>[^.\n]+))?`,
    typeMode: "CREDIT",
    merchantConst: "HDFC ACCOUNT CREDIT",
    dateFormats: ["dd/MM/yy 'at' HH:mm:ss"],
    channel: "EMAIL",
  },

  // --- slice --------------------------------------------------------------
  {
    id: "email-slice-cc-spend-v1",
    label: "slice credit card spend (email)",
    senderPattern: SLICE,
    bodyPattern: String.raw`₹\s*(?<amount>${AMT}) spent on your slice credit card xx(?<last4>\d{4})${GAP}${SLICE_DATE}${row("To", "merchant")}${SLICE_RRN}`,
    typeMode: "DEBIT",
    dateFormats: ["dd-MMM-yy", "d-MMM-yy"],
    channel: "EMAIL",
  },
  {
    id: "email-slice-upi-debit-v1",
    label: "slice account UPI debit (email)",
    senderPattern: SLICE,
    bodyPattern: String.raw`₹\s*(?<amount>${AMT}) debited from your slice account xx(?<last4>\d{4})${GAP}${SLICE_DATE}${row("To", "merchant")}${SLICE_RRN}`,
    typeMode: "DEBIT",
    dateFormats: ["dd-MMM-yy", "d-MMM-yy"],
    channel: "EMAIL",
  },
  {
    id: "email-slice-upi-credit-v1",
    label: "slice account UPI credit (email)",
    senderPattern: SLICE,
    bodyPattern: String.raw`You have received ₹\s*(?<amount>${AMT}) via UPI in your slice bank account xx(?<last4>\d{4})${GAP}${SLICE_DATE}${row("From", "merchant")}${SLICE_RRN}`,
    typeMode: "CREDIT",
    dateFormats: ["dd-MMM-yy", "d-MMM-yy"],
    channel: "EMAIL",
  },
  {
    id: "email-slice-credit-v1",
    label: "slice account credit (email)",
    senderPattern: SLICE,
    bodyPattern: String.raw`You have received ₹\s*(?<amount>${AMT}) in your slice bank a\/c xx(?<last4>\d{4})${GAP}${row(
      "Transaction Date",
      "date",
      String.raw`\d{1,2}-[A-Za-z]{3}-\d{2}`
    )}${row("Sender Name", "merchant")}Ref No\.?\s*\n\s*(?<ref>[A-Za-z0-9]{6,})`,
    typeMode: "CREDIT",
    dateFormats: ["dd-MMM-yy", "d-MMM-yy"],
    channel: "EMAIL",
  },

  // --- Bank of Baroda (English paragraph of the bilingual mail) -------------
  {
    // "self-linked/third party" is fixed wording: it can't tell a self-transfer
    // from paying someone (catalog §2.3), so this stays an ordinary debit.
    id: "email-bob-world-transfer-v1",
    label: "BoB bob World transfer (email)",
    senderPattern: BOB,
    bodyPattern: String.raw`Rs\.?\s*(?<amount>${AMT}) debited from A\/c no\.? X*(?<last4>\d{4}) on (?<date>\d{2}[\/-]\d{2}[\/-]\d{4}) via bob World and transferred to [^\n]*? with transaction Id (?<ref>[A-Za-z0-9]{6,})`,
    typeMode: "DEBIT",
    merchantConst: "BOB WORLD TRANSFER",
    dateFormats: ["dd/MM/yyyy", "dd-MM-yyyy"],
    channel: "EMAIL",
  },
  {
    id: "email-bob-world-neft-v1",
    label: "BoB bob World NEFT (email)",
    senderPattern: BOB,
    bodyPattern: String.raw`NEFT of Rs\.?\s*(?<amount>${AMT}) to (?<merchant>[^\n]+?) is accepted via bob World on (?<date>\d{2}[\/-]\d{2}[\/-]\d{4}) with UTR no\.? (?<ref>[A-Za-z0-9]{6,})`,
    typeMode: "DEBIT",
    dateFormats: ["dd/MM/yyyy", "dd-MM-yyyy"],
    channel: "EMAIL",
  },

  // --- ICICI credit cards ---------------------------------------------------
  {
    // The time is 12-hour with no AM/PM: the rule engine resolves it against
    // the email's Date header. UPI spends on the RuPay card put the RRN and a
    // truncated payee in "Info: UPI-<RRN>-<payee>".
    id: "email-icici-cc-spend-v1",
    label: "ICICI credit card spend (email)",
    senderPattern: ICICI,
    bodyPattern: String.raw`ICICI Bank Credit Card XX(?<last4>\d{4}) has been used for a transaction of INR (?<amount>${AMT}) on (?<date>[A-Za-z]{3} \d{1,2}, \d{4} at \d{2}:\d{2}:\d{2})\.?\s*Info:\s*(?:UPI-(?<ref>\d{12})-)?(?<merchant>[^\n]+?)\.?\s*(?:\n|$)`,
    typeMode: "DEBIT",
    dateFormats: ["MMM dd, yyyy 'at' hh:mm:ss", "MMM d, yyyy 'at' hh:mm:ss"],
    channel: "EMAIL",
  },
  {
    id: "email-icici-cc-reversal-v1",
    label: "ICICI credit card reversal (email)",
    senderPattern: ICICI,
    bodyPattern: String.raw`reversal of INR (?<amount>${AMT}) has been done on your ICICI Bank Credit Card XX(?<last4>\d{4}) on (?<date>[A-Za-z]+ \d{1,2}, \d{4})`,
    typeMode: "CREDIT",
    merchantConst: "ICICI CARD REVERSAL",
    dateFormats: ["MMMM dd, yyyy", "MMMM d, yyyy", "MMM dd, yyyy", "MMM d, yyyy"],
    channel: "EMAIL",
  },

  // --- YES BANK credit card ---------------------------------------------------
  {
    // UPI-on-card payees look like "UPI_EXAMPLE": the prefix isn't the payee.
    id: "email-yes-cc-spend-v1",
    label: "YES BANK credit card spend (email)",
    senderPattern: YES,
    bodyPattern: String.raw`INR (?<amount>${AMT}) has been spent on your YES BANK Credit Card ending with (?<last4>\d{4}) at (?:UPI_)?(?<merchant>[^\n]+?) on (?<date>\d{2}-\d{2}-\d{4} at \d{2}:\d{2}:\d{2} ?[AaPp]\.?[Mm]\.?)`,
    typeMode: "DEBIT",
    dateFormats: ["dd-MM-yyyy 'at' hh:mm:ss a", "dd-MM-yyyy 'at' hh:mm:ssa"],
    channel: "EMAIL",
  },
];

/**
 * Inserts the email rules once (flag per version), when email is connected
 * or synced, so `db/client.ts` doesn't need to know about email. INSERT OR
 * IGNORE keeps a rule the user already edited.
 */
export async function ensureEmailRuleSeeds(): Promise<void> {
  const db = await getDb();
  const done = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM app_kv WHERE key = ?",
    [FLAG]
  );
  if (done) return;
  const now = Date.now();
  await db.withTransactionAsync(async () => {
    for (const r of EMAIL_PARSING_RULES) {
      await db.runAsync(
        `INSERT OR IGNORE INTO parsing_rules
           (id, label, sender_pattern, body_pattern, flags, type_mode, merchant_const,
            date_formats, priority, source, enabled, hit_count, created_at, channel)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 'SEED', 1, 0, ?, 'EMAIL')`,
        [
          r.id,
          r.label,
          r.senderPattern,
          r.bodyPattern,
          r.flags ?? "i",
          r.typeMode,
          r.merchantConst ?? null,
          JSON.stringify(r.dateFormats ?? []),
          now,
        ]
      );
    }
    await db.runAsync(
      "INSERT INTO app_kv (key, value) VALUES (?, '1') ON CONFLICT(key) DO UPDATE SET value = excluded.value",
      [FLAG]
    );
  });
}

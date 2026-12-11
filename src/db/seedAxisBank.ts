import type { SQLiteDatabase } from "expo-sqlite";
import { newId } from "@/lib/id";
import type { SeedRule } from "./seedParsingRules";

/**
 * One-shot flag (see seedYesBankRcs) so this also retrofits installs whose
 * sender_allowlist/parsing_rules tables are already non-empty — the seedV2 /
 * seedParsingRules "only when empty" guards would otherwise skip them forever.
 */
const FLAG = "seed:axisBank:done";

const AMT = "[\\d,]+(?:\\.\\d+)?";

/**
 * Axis Bank's `canHandle()` (ground-truth Kotlin parser) accepts any sender
 * containing "AXIS BANK" / "AXISBANK" / "AXISBK" / "AXISB", the DLT `-S`
 * suffixed codes (e.g. `JX-AXISBK-S`), and the bare exact ids "AXISBK" /
 * "AXISBANK" / "AXIS". A single "*AXIS*" substring glob would already cover
 * all of those, but we keep the three explicit alternatives in the
 * parsing_rules sender pattern for parity with how the Kotlin source spells
 * them out (ruleEngine's compileSenderPattern splits on "|" correctly).
 */
const SENDER_PATTERN = "*AXISBK*|*AXISBANK*|*AXIS*";

/**
 * sender_allowlist rows are matched by prefilter.ts's patternToRegex, which
 * (unlike ruleEngine's compileSenderPattern) does NOT split on "|" — a single
 * row containing a literal "|" would require that character in the sender
 * text and never match. "*AXIS*" alone is already a superset of the other
 * two alternatives, so one row is sufficient here.
 */
const SENDER_ALLOWLIST_PATTERNS = ["*AXIS*"];

/**
 * Axis Bank SMS shapes, translated from the ground-truth Kotlin parser's
 * per-field regexes (extractAmount/extractMerchant/extractAccountLast4/
 * extractReference), which try several small patterns in sequence rather
 * than one combined pattern. Each rule below merges the relevant small
 * patterns for one real message shape into a single named-group regex:
 *
 *  - UPI debit:  "INR 500.00 debited from A/c no. XX1234 on 05-10-25 to VPA
 *    merchant@ybl UPI/DR/307612345678/Merchant Name. Not you? Call ..."
 *  - UPI credit: "INR 1500.00 credited to A/c no. XX5678 on 07-07-26
 *    UPI/CR/307698765432/Jane Doe. Info - UPI Credit. Avl Bal INR 20,000.00"
 *  - Credit-card spend (multi-line): "Spent INR 131.00\nAxis Bank Card no.
 *    XX0818\n05-10-25 09:43:27 IST\nSwiggy\nAvl Limit: INR 100000.00"
 *  - ATM withdrawal: "INR 2000.00 debited from A/c no. XX4321 on 06-07-26
 *    at AXIS BANK ATM MG Road. Avl Bal INR 5,000.00" — the Kotlin parser
 *    special-cases "debited from a/c no." + "on axis bank" (and, more
 *    loosely, any "atm"/"cash withdrawal" + "debited" message) to a
 *    constant "ATM" merchant instead of trying to parse a merchant name.
 */
export const AXIS_UPI_DEBIT_RULE: SeedRule = {
  id: "axis-upi-debit-v1",
  label: "Axis UPI debit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `INR\\s+(?<amount>${AMT})\\s+debited from A\\/c no\\.\\s+(?<last4>[Xx*\\d]+)\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2})[^\\n]*?UPI\\/[^\\/]+\\/(?<ref>\\d+)\\/(?<merchant>[^\\n.]+?)(?:\\.|\\s*Not you|\\s*$)`,
  typeMode: "DEBIT",
  dateFormats: ["dd-MM-yy"],
};

export const AXIS_UPI_CREDIT_RULE: SeedRule = {
  id: "axis-upi-credit-v1",
  label: "Axis UPI credit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `INR\\s+(?<amount>${AMT})\\s+credited to A\\/c no\\.\\s+(?<last4>[Xx*\\d]+)\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2})[^\\n]*?UPI\\/[^\\/]+\\/(?<ref>\\d+)\\/(?<merchant>[^\\n.]+?)(?:\\.|\\s*Info|\\s*$)`,
  typeMode: "CREDIT",
  dateFormats: ["dd-MM-yy"],
};

export const AXIS_CC_SPEND_RULE: SeedRule = {
  id: "axis-cc-spend-v1",
  label: "Axis credit card spend",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Spent\\s+INR\\s+(?<amount>${AMT})\\s*\\n\\s*(?:Axis Bank )?Card no\\.\\s+(?<last4>[Xx*\\d]+)\\s*\\n\\s*(?<date>\\d{2}-\\d{2}-\\d{2}\\s+\\d{2}:\\d{2}:\\d{2})\\s*(?:IST)?\\s*\\n\\s*(?<merchant>[^\\n]+?)\\s*\\n\\s*Avl (?:Limit|Lmt)`,
  typeMode: "DEBIT",
  dateFormats: ["dd-MM-yy HH:mm:ss"],
};

export const AXIS_ATM_WITHDRAWAL_RULE: SeedRule = {
  id: "axis-atm-withdrawal-v1",
  label: "Axis ATM withdrawal",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `INR\\s+(?<amount>${AMT})\\s+debited from A\\/c no\\.\\s+(?<last4>[Xx*\\d]+)\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2})[^\\n]*?ATM`,
  typeMode: "DEBIT",
  merchantConst: "ATM",
  dateFormats: ["dd-MM-yy"],
};

export const AXIS_DEBIT_CARD_SPEND_RULE: SeedRule = {
  id: "axis-debit-card-spend-v1",
  label: "Axis debit card spend",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `INR\\s+(?<amount>${AMT})\\s+debited from A\\/c no\\.\\s+(?<last4>[Xx*\\d]+)\\s+on\\s+(?<merchant>[^0-9]+?)\\s+(?<date>\\d{2}-\\d{2}-\\d{4}(?:\\s+\\d{2}:\\d{2}:\\d{2})?)\\s*(?:IST)?`,
  typeMode: "DEBIT",
  dateFormats: ["dd-MM-yyyy HH:mm:ss", "dd-MM-yyyy"],
};

export const AXIS_CC_SPEND_ALT_RULE: SeedRule = {
  id: "axis-cc-spend-alt-v1",
  label: "Axis credit card spend alternative",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Spent\\s*\\n\\s*(?:Axis Bank )?Card no\\.\\s+(?<last4>[Xx*\\d]+)\\s*\\n\\s*INR\\s+(?<amount>${AMT})\\s*\\n\\s*(?<date>\\d{2}-\\d{2}-\\d{2}\\s+\\d{2}:\\d{2}:\\d{2})\\s*(?:IST)?\\s*\\n\\s*(?<merchant>[^\\n]+?)\\s*\\n\\s*Avl (?:Limit|Lmt)`,
  typeMode: "DEBIT",
  dateFormats: ["dd-MM-yy HH:mm:ss"],
};

export const AXIS_GENERAL_CREDIT_RULE: SeedRule = {
  id: "axis-general-credit-v1",
  label: "Axis general credit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `INR\\s+(?<amount>${AMT})\\s+credited to A\\/c no\\.\\s+(?<last4>[Xx*\\d]+)\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2})\\. Info\\s*[-–]\\s*(?<merchant>[^\\n.]+?)(?:\\.|\\s*$)`,
  typeMode: "CREDIT",
  dateFormats: ["dd-MM-yy"],
};

const AXIS_BANK_RULES: SeedRule[] = [
  AXIS_UPI_DEBIT_RULE,
  AXIS_UPI_CREDIT_RULE,
  AXIS_CC_SPEND_RULE,
  AXIS_ATM_WITHDRAWAL_RULE,
  AXIS_DEBIT_CARD_SPEND_RULE,
  AXIS_CC_SPEND_ALT_RULE,
  AXIS_GENERAL_CREDIT_RULE,
];

/**
 * Retrofits the Axis Bank sender + parsing rules onto an existing install.
 * Idempotent via FLAG; the allowlist insert also uses OR IGNORE against the
 * pattern's own UNIQUE index as a second guard.
 */
export async function seedAxisBank(db: SQLiteDatabase): Promise<void> {
  const done = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM app_kv WHERE key = ?",
    [FLAG]
  );
  if (done) return;

  for (const pattern of SENDER_ALLOWLIST_PATTERNS) {
    await db.runAsync(
      "INSERT OR IGNORE INTO sender_allowlist (id, pattern, label, enabled) VALUES (?, ?, ?, 1)",
      [newId(), pattern, "Axis Bank"]
    );
  }

  let priority = 100;
  for (const r of AXIS_BANK_RULES) {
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

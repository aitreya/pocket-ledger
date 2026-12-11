import type { SQLiteDatabase } from "expo-sqlite";
import { newId } from "@/lib/id";
import type { SeedRule } from "./seedParsingRules";

/**
 * One-shot flag so this also retrofits installs whose
 * sender_allowlist/parsing_rules tables are already non-empty.
 */
const FLAG = "seed:cboiBank:done";

const AMT = "[\\d,]+(?:\\.\\d+)?";

/**
 * Central Bank of India's `canHandle()` (ground-truth Kotlin) accepts senders
 * containing "CENTBK", "CBOI", "CENTRALBANK", or "CENTRAL", and matching
 * DLT patterns like `XX-CENTBK-X` or `XX-CBOI-X`.
 */
const SENDER_PATTERNS = ["*CENTBK*", "*CBOI*", "*CENTRALBANK*", "*CENTRAL*"];
const SENDER_PATTERN = SENDER_PATTERNS.join("|");

/**
 * UPI Debit rule: "A/c xxxxxx1234 debited by Rs.1,500.00 on 07-07-26 to merchant@ybl via UPI. Ref No. 627192837192. Clear Bal Rs.25,000.50 CR -CBoI"
 */
export const CBOI_UPI_DEBIT_RULE: SeedRule = {
  id: "cboi-upi-debit-v1",
  label: "Central Bank of India UPI debit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `(?:A\\/c(?:\\s+ending)?|account)\\s+(?<last4>[xX*\\d]+)\\s+debited\\s+by\\s+Rs\\.?\\s*(?<amount>${AMT})\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2,4})(?:\\s+to\\s+(?<merchant>\\S+?))?(?:\\s+via\\s+UPI)?\\.?\\s+Ref\\s+No\\.?\\s*(?<ref>\\w+)`,
  typeMode: "DEBIT",
  merchantConst: "UPI Payment",
  dateFormats: ["dd-MM-yy", "dd-MM-yyyy"],
};

/**
 * UPI Credit rule: "A/c xxxxxx1234 credited by Rs.5,000.00 on 07-07-26 from sender@ybl via UPI. Ref No 627192837192. Clear Bal Rs.35,000.00 CR -CBoI"
 */
export const CBOI_UPI_CREDIT_RULE: SeedRule = {
  id: "cboi-upi-credit-v1",
  label: "Central Bank of India UPI credit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `(?:A\\/c(?:\\s+ending)?|account)\\s+(?<last4>[xX*\\d]+)\\s+credited\\s+by\\s+Rs\\.?\\s*(?<amount>${AMT})\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2,4})\\s+from\\s+(?<merchant>\\S+?)(?:\\s+via\\s+UPI)?\\.?\\s+Ref\\s+No\\.?\\s*(?<ref>\\w+)`,
  typeMode: "CREDIT",
  merchantConst: "UPI Credit",
  dateFormats: ["dd-MM-yy", "dd-MM-yyyy"],
};

/**
 * Transfer Credit rule (using By.NAME): "A/c xxxxxx1234 credited by Rs.10,000.00 on 07-07-26 By.JOHN DOE-CBoI"
 */
export const CBOI_TRANSFER_CREDIT_RULE: SeedRule = {
  id: "cboi-transfer-credit-v1",
  label: "Central Bank of India transfer credit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `(?:A\\/c(?:\\s+ending)?|account)\\s+(?<last4>[xX*\\d]+)\\s+credited\\s+by\\s+Rs\\.?\\s*(?<amount>${AMT})\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2,4})\\s+By[.\\s]+(?<merchant>.+?)(?:-CBoI|-CBOI|-CENTBK|$)`,
  typeMode: "CREDIT",
  dateFormats: ["dd-MM-yy", "dd-MM-yyyy"],
};

/**
 * Debit (amount leading): "Rs.500.00 debited from A/c xxxxxx1234 on 07-07-26 to merchant@ybl. Ref No. 627192837192. Clear Bal Rs.4200.00 CR -CBoI"
 */
export const CBOI_DEBIT_AMOUNT_LEADING_RULE: SeedRule = {
  id: "cboi-debit-amount-leading-v1",
  label: "Central Bank of India debit (amount leading)",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Rs\\.?\\s*(?<amount>${AMT})\\s+debited\\s+(?:from\\s+)?(?:A\\/c(?:\\s+ending)?|account)\\s+(?<last4>[xX*\\d]+)\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2,4})(?:\\s+to\\s+(?<merchant>\\S+?))?(?:\\s+via\\s+UPI)?\\.?\\s+Ref\\s+No\\.?\\s*(?<ref>\\w+)`,
  typeMode: "DEBIT",
  merchantConst: "UPI Payment",
  dateFormats: ["dd-MM-yy", "dd-MM-yyyy"],
};

/**
 * Credit (amount leading): "Rs.5,000.00 credited to A/c xxxxxx1234 on 07-07-26 from sender@ybl. Ref No 627192837192. Total Bal Rs.35,000.00 CR -CBoI"
 */
export const CBOI_CREDIT_AMOUNT_LEADING_RULE: SeedRule = {
  id: "cboi-credit-amount-leading-v1",
  label: "Central Bank of India credit (amount leading)",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Rs\\.?\\s*(?<amount>${AMT})\\s+credited\\s+(?:to\\s+)?(?:A\\/c(?:\\s+ending)?|account)\\s+(?<last4>[xX*\\d]+)\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2,4})\\s+from\\s+(?<merchant>\\S+?)(?:\\s+via\\s+UPI)?\\.?\\s+Ref\\s+No\\.?\\s*(?<ref>\\w+)`,
  typeMode: "CREDIT",
  merchantConst: "UPI Credit",
  dateFormats: ["dd-MM-yy", "dd-MM-yyyy"],
};

export const CBOI_BANK_RULES: SeedRule[] = [
  CBOI_UPI_DEBIT_RULE,
  CBOI_UPI_CREDIT_RULE,
  CBOI_TRANSFER_CREDIT_RULE,
  CBOI_DEBIT_AMOUNT_LEADING_RULE,
  CBOI_CREDIT_AMOUNT_LEADING_RULE,
];

export async function seedcboiBank(db: SQLiteDatabase): Promise<void> {
  const done = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM app_kv WHERE key = ?",
    [FLAG]
  );
  if (done) return;

  for (const pattern of SENDER_PATTERNS) {
    await db.runAsync(
      "INSERT OR IGNORE INTO sender_allowlist (id, pattern, label, enabled) VALUES (?, ?, ?, 1)",
      [newId(), pattern, "Central Bank of India"]
    );
  }

  let priority = 100;
  for (const r of CBOI_BANK_RULES) {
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

import type { SQLiteDatabase } from "expo-sqlite";
import { newId } from "@/lib/id";
import type { SeedRule } from "./seedParsingRules";

/**
 * One-shot flag so this retrofits installs whose
 * sender_allowlist/parsing_rules tables are already non-empty.
 */
const FLAG = "seed:keralaGraminBank:done";

const AMT = "[\\d,]+(?:\\.\\d+)?";

/**
 * Senders from Kotlin KeralaGraminBankParser canHandle():
 * KGBANK, KERALA GRAMIN, KERALAGR.
 */
const SENDER_PATTERNS = ["*KGBANK*", "*KERALAGR*", "*KERALA GRAMIN*"];
const SENDER_PATTERN = SENDER_PATTERNS.join("|");

/**
 * Debit rule (UPI): "Your a/c no. XXXX12345 is debited for Rs.160.00 on 28/7/25 05:06 PM and credited to a/c no. XXXXX00019 (UPI Ref no 170632692557)"
 */
export const KERALA_GRAMIN_UPI_DEBIT_RULE: SeedRule = {
  id: "keralagramin-upi-debit-v1",
  label: "Kerala Gramin Bank UPI debit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Your (?:a/c no\\.|Account)\\s+(?<last4>[Xx*\\d]+)\\s+is debited for (?:Rs\\.?|INR)\\s*(?<amount>${AMT})\\s+on\\s+(?<date>\\d{1,2}/\\d{1,2}/\\d{2,4}\\s+\\d{1,2}:\\d{2}\\s*(?:AM|PM|am|pm)?)\\s+and credited to (?:a/c no\\.|Account)\\s+[Xx*\\d]+\\s+\\(UPI Ref(?:\\s*no\\.?)?\\s*(?<ref>\\d+)\\)`,
  typeMode: "DEBIT",
  merchantConst: "UPI Transfer",
  dateFormats: ["d/M/yy h:mm a", "d/M/yyyy h:mm a", "d/M/yy hh:mm a", "d/M/yyyy hh:mm a"],
};

/**
 * Credit rule (UPI): "Dear Customer, Account XXXX123 is credited with INR 3000 on 20-10-2025 08:15:26 from 7025784485@upi. UPI Ref. no. 529807237409"
 */
export const KERALA_GRAMIN_UPI_CREDIT_RULE: SeedRule = {
  id: "keralagramin-upi-credit-v1",
  label: "Kerala Gramin Bank UPI credit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Dear Customer,\\s+Account\\s+(?<last4>[Xx*\\d]+)\\s+is credited with\\s+(?:Rs\\.?|INR)\\s*(?<amount>${AMT})\\s+on\\s+(?<date>\\d{1,2}[/-]\\d{1,2}[/-]\\d{2,4}\\s+\\d{1,2}:\\d{2}:\\d{2})\\s+from\\s+(?<merchant>[^.\\s]+@[a-zA-Z]+)\\.?\\s+UPI Ref\\.?\\s*no\\.?\\s*(?<ref>\\d+)`,
  typeMode: "CREDIT",
  dateFormats: ["dd-MM-yyyy HH:mm:ss", "d-M-yyyy H:m:s"],
};

/**
 * Generic debit fallback if not matched by UPI debit rule
 */
export const KERALA_GRAMIN_GENERIC_DEBIT_RULE: SeedRule = {
  id: "keralagramin-generic-debit-v1",
  label: "Kerala Gramin Bank generic debit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Your (?:a/c no\\.|Account)\\s+(?<last4>[Xx*\\d]+)\\s+is debited for (?:Rs\\.?|INR)\\s*(?<amount>${AMT})\\s+on\\s+(?<date>\\d{1,2}[/-]\\d{1,2}[/-]\\d{2,4}\\s+\\d{1,2}:\\d{2}(?::\\d{2})?\\s*(?:AM|PM|am|pm)?)`,
  typeMode: "DEBIT",
  dateFormats: ["d/M/yy h:mm a", "d/M/yyyy h:mm a", "dd-MM-yyyy HH:mm:ss", "d-M-yyyy H:m:s"],
};

/**
 * Generic credit fallback if not matched by UPI credit rule
 */
export const KERALA_GRAMIN_GENERIC_CREDIT_RULE: SeedRule = {
  id: "keralagramin-generic-credit-v1",
  label: "Kerala Gramin Bank generic credit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Dear Customer,\\s+Account\\s+(?<last4>[Xx*\\d]+)\\s+is credited with\\s+(?:Rs\\.?|INR)\\s*(?<amount>${AMT})\\s+on\\s+(?<date>\\d{1,2}[/-]\\d{1,2}[/-]\\d{2,4}\\s+\\d{1,2}:\\d{2}(?::\\d{2})?\\s*(?:AM|PM|am|pm)?)`,
  typeMode: "CREDIT",
  dateFormats: ["dd-MM-yyyy HH:mm:ss", "d-M-yyyy H:m:s", "d/M/yy h:mm a", "d/M/yyyy h:mm a"],
};

export const KERALA_GRAMIN_BANK_RULES: SeedRule[] = [
  KERALA_GRAMIN_UPI_DEBIT_RULE,
  KERALA_GRAMIN_UPI_CREDIT_RULE,
  KERALA_GRAMIN_GENERIC_DEBIT_RULE,
  KERALA_GRAMIN_GENERIC_CREDIT_RULE,
];

export async function seedKeralaGraminBank(db: SQLiteDatabase): Promise<void> {
  const done = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM app_kv WHERE key = ?",
    [FLAG]
  );
  if (done) return;

  for (const pattern of SENDER_PATTERNS) {
    await db.runAsync(
      "INSERT OR IGNORE INTO sender_allowlist (id, pattern, label, enabled) VALUES (?, ?, ?, 1)",
      [newId(), pattern, "Kerala Gramin Bank"]
    );
  }

  let priority = 100;
  for (const r of KERALA_GRAMIN_BANK_RULES) {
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

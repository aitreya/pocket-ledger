import type { SQLiteDatabase } from "expo-sqlite";
import { newId } from "@/lib/id";
import type { SeedRule } from "./seedParsingRules";

/**
 * One-shot flag so this also retrofits installs whose
 * sender_allowlist/parsing_rules tables are already non-empty.
 */
const FLAG = "seed:dhanlaxmiBank:done";

const AMT = "[\\d,]+(?:\\.\\d+)?";

const SENDER_PATTERNS = ["*DHANBK*", "*DHANLAXMI*"];
const SENDER_PATTERN = SENDER_PATTERNS.join("|");

export const DHANLAXMI_UPI_DEBIT_RULE: SeedRule = {
  id: "dhanlaxmi-upi-debit-v1",
  label: "Dhanlaxmi Bank UPI debit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `INR\\s+(?<amount>${AMT})\\s+is\\s+debited\\s+from\\s+A\\/c\\s+(?<last4>[Xx*\\d]+)\\s+on\\s+(?<date>\\d{2}-[A-Za-z]{3}-\\d{4}(?:\\s+\\d{2}:\\d{2}:\\d{2})?)\\s*(?:-\\s*\"?UPI\\s+TXN:\\s*\\/(?<ref>\\d+)(?:-[A-Za-z0-9]+)?(?:\\s*\\/(?:Payment\\s+from|payment\\s+on)\\s+(?<merchant>[^/\"\\n]+))?\\\"?)?`,
  typeMode: "DEBIT",
  merchantConst: "UPI PAYMENT",
  dateFormats: ["dd-MMM-yyyy", "dd-MMM-yyyy HH:mm:ss"],
};

export const DHANLAXMI_UPI_CREDIT_RULE: SeedRule = {
  id: "dhanlaxmi-upi-credit-v1",
  label: "Dhanlaxmi Bank UPI credit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `INR\\s+(?<amount>${AMT})\\s+is\\s+credited\\s+to\\s+A\\/c\\s+(?<last4>[Xx*\\d]+)\\s+on\\s+(?<date>\\d{2}-[A-Za-z]{3}-\\d{4}(?:\\s+\\d{2}:\\d{2}:\\d{2})?)\\s*(?:-\\s*\"?UPI\\s+TXN:\\s*\\/(?<ref>\\d+)(?:-[A-Za-z0-9]+)?(?:\\s*\\/(?:Payment\\s+from|payment\\s+on)\\s+(?<merchant>[^/\"\\n]+))?\\\"?)?`,
  typeMode: "CREDIT",
  merchantConst: "UPI PAYMENT",
  dateFormats: ["dd-MMM-yyyy", "dd-MMM-yyyy HH:mm:ss"],
};

export const DHANLAXMI_INTERNAL_DEBIT_RULE: SeedRule = {
  id: "dhanlaxmi-internal-debit-v1",
  label: "Dhanlaxmi Bank internal debit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Your\\s+a\\/c\\s+no\\.\\s*(?<last4>[Xx*\\d]+)\\s+is\\s+debited\\s+for\\s+Rs\\.?\\s*(?<amount>${AMT})\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2,4}(?:\\s+\\d{2}:\\d{2}:\\d{2})?)`,
  typeMode: "DEBIT",
  merchantConst: "INTERNAL TRANSFER",
  dateFormats: ["dd-MM-yy", "dd-MM-yyyy", "dd-MM-yy HH:mm:ss", "dd-MM-yyyy HH:mm:ss"],
};

export const DHANLAXMI_INTERNAL_CREDIT_RULE: SeedRule = {
  id: "dhanlaxmi-internal-credit-v1",
  label: "Dhanlaxmi Bank internal credit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Your\\s+a\\/c\\s+no\\.\\s*(?<last4>[Xx*\\d]+)\\s+is\\s+credited\\s+for\\s+Rs\\.?\\s*(?<amount>${AMT})\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2,4}(?:\\s+\\d{2}:\\d{2}:\\d{2})?)`,
  typeMode: "CREDIT",
  merchantConst: "INTERNAL TRANSFER",
  dateFormats: ["dd-MM-yy", "dd-MM-yyyy", "dd-MM-yy HH:mm:ss", "dd-MM-yyyy HH:mm:ss"],
};

export const DHANLAXMI_BANK_RULES: SeedRule[] = [
  DHANLAXMI_UPI_DEBIT_RULE,
  DHANLAXMI_UPI_CREDIT_RULE,
  DHANLAXMI_INTERNAL_DEBIT_RULE,
  DHANLAXMI_INTERNAL_CREDIT_RULE,
];

export async function seeddhanlaxmiBank(db: SQLiteDatabase): Promise<void> {
  const done = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM app_kv WHERE key = ?",
    [FLAG]
  );
  if (done) return;

  for (const pattern of SENDER_PATTERNS) {
    await db.runAsync(
      "INSERT OR IGNORE INTO sender_allowlist (id, pattern, label, enabled) VALUES (?, ?, ?, 1)",
      [newId(), pattern, "Dhanlaxmi Bank"]
    );
  }

  let priority = 100;
  for (const r of DHANLAXMI_BANK_RULES) {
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

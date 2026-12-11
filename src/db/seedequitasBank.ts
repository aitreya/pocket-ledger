import type { SQLiteDatabase } from "expo-sqlite";
import { newId } from "@/lib/id";
import type { SeedRule } from "./seedParsingRules";

/**
 * One-shot flag so this also retrofits installs whose
 * sender_allowlist/parsing_rules tables are already non-empty.
 */
const FLAG = "seed:equitasBank:done";

const AMT = "[\\d,]+(?:\\.\\d+)?";

const SENDER_PATTERNS = ["*EQUTAS*", "*EQUITA*", "*EQUITS*"];
const SENDER_PATTERN = SENDER_PATTERNS.join("|");

export const EQUITAS_UPI_DEBIT_RULE: SeedRule = {
  id: "equitas-upi-debit-v1",
  label: "Equitas Bank UPI debit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `INR\\s+(?<amount>${AMT})\\s+debited\\s+via\\s+UPI\\s+from\\s+(?:Equitas\\s+)?A\\/c\\s+(?<last4>[Xx*\\d]+)(?:\\s+-?Ref[:\\s]*(?<ref>[A-Z0-9]+))?\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2,4})\\s+to\\s+(?<merchant>[^.]+?)(?:\\.\\s*Avl|\\.\\s*Not|\\.Not|\\.$)`,
  typeMode: "DEBIT",
  dateFormats: ["dd-MM-yy", "dd-MM-yyyy"],
};

export const EQUITAS_UPI_CREDIT_RULE: SeedRule = {
  id: "equitas-upi-credit-v1",
  label: "Equitas Bank UPI credit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `INR\\s+(?<amount>${AMT})\\s+credited\\s+via\\s+UPI\\s+to\\s+(?:Equitas\\s+)?A\\/c\\s+(?<last4>[Xx*\\d]+)(?:\\s+-?Ref[:\\s]*(?<ref>[A-Z0-9]+))?\\s+on\\s+(?<date>\\d{2}-\\d{2}-\\d{2,4})\\s+from\\s+(?<merchant>[^.]+?)(?:\\.\\s*Avl|\\.\\s*Not|\\.Not|\\.$)`,
  typeMode: "CREDIT",
  dateFormats: ["dd-MM-yy", "dd-MM-yyyy"],
};

export const EQUITAS_BANK_RULES: SeedRule[] = [
  EQUITAS_UPI_DEBIT_RULE,
  EQUITAS_UPI_CREDIT_RULE,
];

export async function seedequitasBank(db: SQLiteDatabase): Promise<void> {
  const done = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM app_kv WHERE key = ?",
    [FLAG]
  );
  if (done) return;

  for (const pattern of SENDER_PATTERNS) {
    await db.runAsync(
      "INSERT OR IGNORE INTO sender_allowlist (id, pattern, label, enabled) VALUES (?, ?, ?, 1)",
      [newId(), pattern, "Equitas Small Finance Bank"]
    );
  }

  let priority = 100;
  for (const r of EQUITAS_BANK_RULES) {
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

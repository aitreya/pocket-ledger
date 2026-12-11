import type { SQLiteDatabase } from "expo-sqlite";
import { newId } from "@/lib/id";
import type { SeedRule } from "./seedParsingRules";

/**
 * One-shot flag so this also retrofits installs whose
 * sender_allowlist/parsing_rules tables are already non-empty.
 */
const FLAG = "seed:keralaBank:done";

const AMT = "[\\d,]+(?:\\.\\d+)?";

/**
 * Senders from Kotlin KeralaBankParser canHandle():
 * Senders containing "KELBNK" (e.g. VM-KELBNK-S)
 */
const SENDER_PATTERNS = ["*KELBNK*"];
const SENDER_PATTERN = SENDER_PATTERNS.join("|");

/**
 * Credited format: "Dear Customer Your A/c no XXXX0024 is credited with 15000.00 on 06-06-2026 by Loan Recovery From : 139451061. Balance is -579822.00 - Kerala Bank"
 */
export const KERALA_CREDITED_RULE: SeedRule = {
  id: "kerala-credited-v1",
  label: "Kerala Bank credited",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Dear Customer Your A\\/c no (?<last4>[Xx*\\d]+) is credited with (?<amount>${AMT}) on (?<date>\\d{2}-\\d{2}-\\d{4})(?: by (?<merchant>.+?)(?:\\s+From\\s*:\\s*(?<ref>\\d+)|\\s*-\\s*Kerala\\s+Bank|\\.|$))?`,
  typeMode: "CREDIT",
  flags: "i",
  dateFormats: ["dd-MM-yyyy"],
};

/**
 * Debited format: "Dear Customer Your A/c no XXXX0024 is debited with 15000.00 on 06-06-2026 by Loan Recovery From : 139451061. Balance is -579822.00 - Kerala Bank"
 */
export const KERALA_DEBITED_RULE: SeedRule = {
  id: "kerala-debited-v1",
  label: "Kerala Bank debited",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Dear Customer Your A\\/c no (?<last4>[Xx*\\d]+) is debited with (?<amount>${AMT}) on (?<date>\\d{2}-\\d{2}-\\d{4})(?: by (?<merchant>.+?)(?:\\s+From\\s*:\\s*(?<ref>\\d+)|\\s*-\\s*Kerala\\s+Bank|\\.|$))?`,
  typeMode: "DEBIT",
  flags: "i",
  dateFormats: ["dd-MM-yyyy"],
};

export const KERALA_BANK_RULES: SeedRule[] = [
  KERALA_CREDITED_RULE,
  KERALA_DEBITED_RULE,
];

/**
 * Retrofits the Kerala Bank senders + parsing rules onto an existing install.
 * Idempotent via FLAG; allowlist inserts use OR IGNORE against the UNIQUE index.
 */
export async function seedKeralaBank(db: SQLiteDatabase): Promise<void> {
  const done = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM app_kv WHERE key = ?",
    [FLAG]
  );
  if (done) return;

  for (const pattern of SENDER_PATTERNS) {
    await db.runAsync(
      "INSERT OR IGNORE INTO sender_allowlist (id, pattern, label, enabled) VALUES (?, ?, ?, 1)",
      [newId(), pattern, "Kerala Bank"]
    );
  }

  let priority = 100;
  for (const r of KERALA_BANK_RULES) {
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

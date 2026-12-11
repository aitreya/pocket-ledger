import type { SQLiteDatabase } from "expo-sqlite";
import { newId } from "@/lib/id";
import type { SeedRule } from "./seedParsingRules";

/**
 * One-shot flag so this also retrofits installs whose
 * sender_allowlist/parsing_rules tables are already non-empty.
 */
const FLAG = "seed:airtelBank:done";

const AMT = "[\\d,]+(?:\\.\\d+)?";

const SENDER_PATTERN = "*AIRBNK*";

export const AIRTEL_CREDIT_RULE: SeedRule = {
  id: "airtel-credit-v1",
  label: "Airtel Payments Bank credit",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Airtel\\s+Payments\\s+Bank\\s+a\\/c\\s+(?:is\\s+)?credited\\s+with\\s+Rs\\.?\\s*(?<amount>${AMT})\\.?(?:\\s*(?:Txn|Transaction)\\s+ID[:\\s]+(?<ref>(?![A-Za-z0-9]*[xX])[A-Za-z0-9]+))?`,
  typeMode: "CREDIT",
  merchantConst: "Airtel Payments Bank Transaction",
};

export const AIRTEL_DEBIT_V1_RULE: SeedRule = {
  id: "airtel-debit-v1",
  label: "Airtel Payments Bank debit (amount leading)",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Rs\\.?\\s*(?<amount>${AMT})\\s+debited\\s+from\\s+Airtel\\s+Payments\\s+Bank\\s+a\\/c(?:\\s*(?:Txn|Transaction)\\s+ID[:\\s]+(?<ref>(?![A-Za-z0-9]*[xX])[A-Za-z0-9]+))?`,
  typeMode: "DEBIT",
  merchantConst: "Airtel Payments Bank Transaction",
};

export const AIRTEL_DEBIT_V2_RULE: SeedRule = {
  id: "airtel-debit-v2",
  label: "Airtel Payments Bank debit (amount trailing)",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Airtel\\s+Payments\\s+Bank\\s+a\\/c\\s+(?:is\\s+)?debited\\s+with\\s+Rs\\.?\\s*(?<amount>${AMT})\\.?(?:\\s*(?:Txn|Transaction)\\s+ID[:\\s]+(?<ref>(?![A-Za-z0-9]*[xX])[A-Za-z0-9]+))?`,
  typeMode: "DEBIT",
  merchantConst: "Airtel Payments Bank Transaction",
};

export const AIRTEL_BANK_RULES: SeedRule[] = [
  AIRTEL_CREDIT_RULE,
  AIRTEL_DEBIT_V1_RULE,
  AIRTEL_DEBIT_V2_RULE,
];

export async function seedAirtelBank(db: SQLiteDatabase): Promise<void> {
  const done = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM app_kv WHERE key = ?",
    [FLAG]
  );
  if (done) return;

  await db.runAsync(
    "INSERT OR IGNORE INTO sender_allowlist (id, pattern, label, enabled) VALUES (?, ?, ?, 1)",
    [newId(), SENDER_PATTERN, "Airtel Payments Bank"]
  );

  let priority = 100;
  for (const r of AIRTEL_BANK_RULES) {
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

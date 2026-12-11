import type { SQLiteDatabase } from "expo-sqlite";
import { newId } from "@/lib/id";
import type { SeedRule } from "./seedParsingRules";

/**
 * One-shot flag so this also retrofits installs whose
 * sender_allowlist/parsing_rules tables are already non-empty.
 */
const FLAG = "seed:hdfcMfBank:done";

const AMT = "[\\d,]+(?:\\.\\d+)?";

const SENDER_PATTERNS = ["*HDFCMF*"];
const SENDER_PATTERN = SENDER_PATTERNS.join("|");

export const HDFCMF_PURCHASE_RULE: SeedRule = {
  id: "hdfcmf-purchase-v1",
  label: "HDFC Mutual Fund purchase",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `(?:SIP\\s+)?(?:Purchase|Invested|Investment)(?:\\s+of)?\\s+Rs\\.?\\s*(?<amount>${AMT})\\s+under\\s+(?<merchant>.+?)\\s+for\\s+Folio\\s+(?:No\\.?\\s*)?(?<ref>[\\w/-]+)(?:\\s+on\\s+(?<date>\\d{2}-[A-Za-z]{3}-\\d{2,4}|\\d{2}\\/\\d{2}\\/\\d{2,4}|\\d{2}-\\d{2}-\\d{2,4}))?`,
  typeMode: "DEBIT",
  dateFormats: ["dd-MM-yy", "dd-MM-yyyy", "dd-MMM-yy", "dd-MMM-yyyy", "dd/MM/yy", "dd/MM/yyyy"],
};

export const HDFCMF_REDEMPTION_RULE: SeedRule = {
  id: "hdfcmf-redemption-v1",
  label: "HDFC Mutual Fund redemption",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Redemption(?:\\s+of)?\\s+Rs\\.?\\s*(?<amount>${AMT})\\s+under\\s+(?<merchant>.+?)\\s+for\\s+Folio\\s+(?:No\\.?\\s*)?(?<ref>[\\w/-]+)(?:\\s+on\\s+(?<date>\\d{2}-[A-Za-z]{3}-\\d{2,4}|\\d{2}\\/\\d{2}\\/\\d{2,4}|\\d{2}-\\d{2}-\\d{2,4}))?`,
  typeMode: "CREDIT",
  dateFormats: ["dd-MM-yy", "dd-MM-yyyy", "dd-MMM-yy", "dd-MMM-yyyy", "dd/MM/yy", "dd/MM/yyyy"],
};

export const HDFCMF_RULES: SeedRule[] = [
  HDFCMF_PURCHASE_RULE,
  HDFCMF_REDEMPTION_RULE,
];

export async function seedhdfcMfBank(db: SQLiteDatabase): Promise<void> {
  const done = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM app_kv WHERE key = ?",
    [FLAG]
  );
  if (done) return;

  for (const pattern of SENDER_PATTERNS) {
    await db.runAsync(
      "INSERT OR IGNORE INTO sender_allowlist (id, pattern, label, enabled) VALUES (?, ?, ?, 1)",
      [newId(), pattern, "HDFC Mutual Fund"]
    );
  }

  let priority = 100;
  for (const r of HDFCMF_RULES) {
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

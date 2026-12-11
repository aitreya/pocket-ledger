import type { SQLiteDatabase } from "expo-sqlite";
import { newId } from "@/lib/id";
import type { SeedRule } from "./seedParsingRules";

/**
 * One-shot flag so this also retrofits installs whose
 * sender_allowlist/parsing_rules tables are already non-empty.
 */
const FLAG = "seed:iobBank:done";

const AMT = "[\\d,]+(?:\\.\\d+)?";

const SENDER_PATTERNS = ["*IOB*", "*IOBCHN*"];
const SENDER_PATTERN = SENDER_PATTERNS.join("|");

// --- UPI Rules (with Ref and Payer/Merchant) ---

export const IOB_UPI_CREDITED_BY_RULE: SeedRule = {
  id: "iob-upi-credited-by-v1",
  label: "IOB UPI credited by",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Your a\\/c no\\.\\s+(?<last4>[Xx*\\d]+)\\s+is\\s+credited\\s+by\\s+Rs\\.?\\s*(?<amount>${AMT})\\s+on\\s+(?<date>\\d{4}-\\d{2}-\\d{2}\\s+\\d{2}(?::\\d{2})?(?::\\d{2})?),\\s+from\\s+(?<merchant>[A-Za-z0-9\\s&._]+)(?:-\\S+?)?\\s*\\(UPI Ref no (?<ref>\\d+)\\)`,
  typeMode: "CREDIT",
  dateFormats: ["yyyy-MM-dd HH:mm:ss", "yyyy-MM-dd HH:mm", "yyyy-MM-dd HH", "yyyy-MM-dd"],
};

export const IOB_UPI_CREDITED_WITH_RULE: SeedRule = {
  id: "iob-upi-credited-with-v1",
  label: "IOB UPI credited with",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Your a\\/c no\\.\\s+(?<last4>[Xx*\\d]+)\\s+credited\\s+with\\s+Rs\\.?\\s*(?<amount>${AMT})\\s+on\\s+(?<date>\\d{4}-\\d{2}-\\d{2}\\s+\\d{2}(?::\\d{2})?(?::\\d{2})?)\\s+from\\s+(?<merchant>[A-Za-z0-9\\s&._]+)(?:-\\S+?)?\\s*\\(UPI Ref no (?<ref>\\d+)\\)`,
  typeMode: "CREDIT",
  dateFormats: ["yyyy-MM-dd HH:mm:ss", "yyyy-MM-dd HH:mm", "yyyy-MM-dd HH", "yyyy-MM-dd"],
};

export const IOB_UPI_DEBITED_BY_RULE: SeedRule = {
  id: "iob-upi-debited-by-v1",
  label: "IOB UPI debited by",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Your a\\/c no\\.\\s+(?<last4>[Xx*\\d]+)\\s+is\\s+debited\\s+by\\s+Rs\\.?\\s*(?<amount>${AMT})\\s+on\\s+(?<date>\\d{4}-\\d{2}-\\d{2}\\s+\\d{2}(?::\\d{2})?(?::\\d{2})?),\\s+to\\s+(?<merchant>[A-Za-z0-9\\s&._]+)(?:-\\S+?)?\\s*\\(UPI Ref no (?<ref>\\d+)\\)`,
  typeMode: "DEBIT",
  dateFormats: ["yyyy-MM-dd HH:mm:ss", "yyyy-MM-dd HH:mm", "yyyy-MM-dd HH", "yyyy-MM-dd"],
};

export const IOB_UPI_DEBITED_FOR_RULE: SeedRule = {
  id: "iob-upi-debited-for-v1",
  label: "IOB UPI debited for",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Your a\\/c no\\.\\s+(?<last4>[Xx*\\d]+)\\s+debited\\s+for\\s+Rs\\.?\\s*(?<amount>${AMT})\\s+on\\s+(?<date>\\d{4}-\\d{2}-\\d{2}\\s+\\d{2}(?::\\d{2})?(?::\\d{2})?)\\s+to\\s+(?<merchant>[A-Za-z0-9\\s&._]+)(?:-\\S+?)?\\s*\\(UPI Ref no (?<ref>\\d+)\\)`,
  typeMode: "DEBIT",
  dateFormats: ["yyyy-MM-dd HH:mm:ss", "yyyy-MM-dd HH:mm", "yyyy-MM-dd HH", "yyyy-MM-dd"],
};

// --- Generic Rules (Fallback / simpler formats) ---

export const IOB_CREDITED_BY_RULE: SeedRule = {
  id: "iob-credited-by-v1",
  label: "IOB credited by",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Your a\\/c no\\.\\s+(?<last4>[Xx*\\d]+)\\s+is\\s+credited\\s+by\\s+Rs\\.?\\s*(?<amount>${AMT})\\s+on\\s+(?<date>\\d{4}-\\d{2}-\\d{2}\\s+\\d{2}(?::\\d{2})?(?::\\d{2})?)`,
  typeMode: "CREDIT",
  dateFormats: ["yyyy-MM-dd HH:mm:ss", "yyyy-MM-dd HH:mm", "yyyy-MM-dd HH", "yyyy-MM-dd"],
};

export const IOB_CREDITED_WITH_RULE: SeedRule = {
  id: "iob-credited-with-v1",
  label: "IOB credited with",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Your a\\/c no\\.\\s+(?<last4>[Xx*\\d]+)\\s+credited\\s+with\\s+Rs\\.?\\s*(?<amount>${AMT})\\s+on\\s+(?<date>\\d{4}-\\d{2}-\\d{2}\\s+\\d{2}(?::\\d{2})?(?::\\d{2})?)`,
  typeMode: "CREDIT",
  dateFormats: ["yyyy-MM-dd HH:mm:ss", "yyyy-MM-dd HH:mm", "yyyy-MM-dd HH", "yyyy-MM-dd"],
};

export const IOB_DEBITED_BY_RULE: SeedRule = {
  id: "iob-debited-by-v1",
  label: "IOB debited by",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Your a\\/c no\\.\\s+(?<last4>[Xx*\\d]+)\\s+is\\s+debited\\s+by\\s+Rs\\.?\\s*(?<amount>${AMT})\\s+on\\s+(?<date>\\d{4}-\\d{2}-\\d{2}\\s+\\d{2}(?::\\d{2})?(?::\\d{2})?)`,
  typeMode: "DEBIT",
  dateFormats: ["yyyy-MM-dd HH:mm:ss", "yyyy-MM-dd HH:mm", "yyyy-MM-dd HH", "yyyy-MM-dd"],
};

export const IOB_DEBITED_FOR_RULE: SeedRule = {
  id: "iob-debited-for-v1",
  label: "IOB debited for",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `Your a\\/c no\\.\\s+(?<last4>[Xx*\\d]+)\\s+debited\\s+for\\s+Rs\\.?\\s*(?<amount>${AMT})\\s+on\\s+(?<date>\\d{4}-\\d{2}-\\d{2}\\s+\\d{2}(?::\\d{2})?(?::\\d{2})?)(?:\\s+to\\s+(?<merchant>[A-Za-z0-9\\s&._]+))?`,
  typeMode: "DEBIT",
  dateFormats: ["yyyy-MM-dd HH:mm:ss", "yyyy-MM-dd HH:mm", "yyyy-MM-dd HH", "yyyy-MM-dd"],
};

export const IOB_BANK_RULES: SeedRule[] = [
  IOB_UPI_CREDITED_BY_RULE,
  IOB_UPI_CREDITED_WITH_RULE,
  IOB_UPI_DEBITED_BY_RULE,
  IOB_UPI_DEBITED_FOR_RULE,
  IOB_CREDITED_BY_RULE,
  IOB_CREDITED_WITH_RULE,
  IOB_DEBITED_BY_RULE,
  IOB_DEBITED_FOR_RULE,
];

export async function seedIobBank(db: SQLiteDatabase): Promise<void> {
  const done = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM app_kv WHERE key = ?",
    [FLAG]
  );
  if (done) return;

  for (const pattern of SENDER_PATTERNS) {
    await db.runAsync(
      "INSERT OR IGNORE INTO sender_allowlist (id, pattern, label, enabled) VALUES (?, ?, ?, 1)",
      [newId(), pattern, "Indian Overseas Bank"]
    );
  }

  let priority = 100;
  for (const r of IOB_BANK_RULES) {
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

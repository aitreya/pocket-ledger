import type { SQLiteDatabase } from "expo-sqlite";
import { newId } from "@/lib/id";
import type { SeedRule } from "./seedParsingRules";

/**
 * One-shot flag (see seedV3) so this also retrofits installs whose
 * sender_allowlist/parsing_rules tables are already non-empty — the seedV2 /
 * seedParsingRules "only when empty" guards would otherwise skip them forever.
 */
const FLAG = "seed:yesBankRcs:done";

const AMT = "[\\d,]+(?:\\.\\d+)?";

const SENDER_PATTERN = "*YES_BANK*";

/**
 * YES Bank now sends card-spend alerts as an RCS Business Message (Google
 * "RBM") rather than plain SMS — the sender header looks like an email
 * address, e.g. `yes_bank_smxdvj2s_agent@rbm.goog`, instead of a DLT short
 * code. Body shape: "INR 500.00 spent on YES BANK Card X9753 @UPI_SUNRISE
 * 02-07-2026 07:45:35 pm. Avl Lmt INR 150,000.00. SMS BLKCC 9753 to
 * 9840909000 if not you" — the payee name rides after a literal `@UPI_`
 * marker rather than "to/at/towards", so neither the generic fallback nor the
 * "add rule from example" auto-detect would pick up a merchant.
 */
export const YES_BANK_RCS_RULE: SeedRule = {
  id: "yesbank-card-spend-rcs-v1",
  label: "YES Bank card spend (RCS)",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `INR\\s+(?<amount>${AMT})\\s+spent on YES\\s*BANK Card\\s+X?(?<last4>\\d{4})\\s+@UPI_(?<merchant>[A-Za-z ]+?)\\s+(?<date>\\d{2}-\\d{2}-\\d{4}\\s+\\d{2}:\\d{2}:\\d{2}\\s*[ap]m)`,
  typeMode: "AUTO",
  dateFormats: ["dd-MM-yyyy hh:mm:ss a"],
};

/**
 * Retrofits the YES Bank RCS card-spend sender + parsing rule onto an existing
 * install. Idempotent via FLAG; the allowlist insert also uses OR IGNORE
 * against the pattern's own UNIQUE index as a second guard.
 */
export async function seedYesBankRcs(db: SQLiteDatabase): Promise<void> {
  const done = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM app_kv WHERE key = ?",
    [FLAG]
  );
  if (done) return;

  await db.runAsync(
    "INSERT OR IGNORE INTO sender_allowlist (id, pattern, label, enabled) VALUES (?, ?, ?, 1)",
    [newId(), SENDER_PATTERN, "YES Bank (RCS)"]
  );

  const r = YES_BANK_RCS_RULE;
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
      100,
      Date.now(),
    ]
  );

  await db.runAsync(
    "INSERT OR REPLACE INTO app_kv (key, value) VALUES (?, ?)",
    [FLAG, String(Date.now())]
  );
}

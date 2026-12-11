import type { SQLiteDatabase } from "expo-sqlite";
import { newId } from "@/lib/id";
import type { SeedRule } from "./seedParsingRules";

/**
 * One-shot flag (see seedYesBankRcs) so this also retrofits installs whose
 * sender_allowlist/parsing_rules tables are already non-empty — the seedV2 /
 * seedParsingRules "only when empty" guards would otherwise skip them forever.
 */
const FLAG = "seed:naviMfBank:done";

const AMT = "[\\d,]+(?:\\.\\d+)?";

const SENDER_PATTERN = "*NAVAMC*";

/**
 * Navi Mutual Fund SIP purchase:
 * "Unit Allotment Update:
 * Your SIP purchase of Rs.499.98 in Navi Nifty Next 50 Index Fund DG has been
 * processed at applicable NAV. The units will be alloted in 1-2 working days.
 * For further queries, please visit the Navi app.
 * Team Navi Mutual Fund"
 *
 * Merges amount / merchant / type logic from the Kotlin parser.
 */
export const NAVI_MF_SIP_RULE: SeedRule = {
  id: "navimf-sip-purchase-v1",
  label: "Navi Mutual Fund SIP purchase",
  senderPattern: SENDER_PATTERN,
  bodyPattern: `unit allotment[\\s\\S]*?purchase\\s+of\\s+Rs\\.?\\s*(?<amount>${AMT})\\s+in\\s+(?<merchant>.+?)\\s+has\\s+been\\s+processed`,
  flags: "is",
  typeMode: "DEBIT",
};

export const NAVI_MF_RULES: SeedRule[] = [
  NAVI_MF_SIP_RULE,
];

/**
 * Retrofits the Navi Mutual Fund sender + parsing rules onto an existing install.
 * Idempotent via FLAG; the allowlist insert also uses OR IGNORE.
 */
export async function seedNaviMfBank(db: SQLiteDatabase): Promise<void> {
  const done = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM app_kv WHERE key = ?",
    [FLAG]
  );
  if (done) return;

  await db.runAsync(
    "INSERT OR IGNORE INTO sender_allowlist (id, pattern, label, enabled) VALUES (?, ?, ?, 1)",
    [newId(), SENDER_PATTERN, "Navi Mutual Fund"]
  );

  let priority = 100;
  for (const r of NAVI_MF_RULES) {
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

import { getDb } from "@/db/client";
import { newId } from "@/lib/id";

const FLAG = "seed:emailSenders:done";

/**
 * Bank alert senders for the EMAIL channel (catalog §1). Only the transaction
 * senders: each bank's statement, marketing and service addresses stay off.
 * Labels equal the bank's SMS allowlist labels so `deriveBank` puts an SMS and
 * an email for the same card on one account.
 */
export const EMAIL_SENDER_SEEDS: { pattern: string; label: string }[] = [
  { pattern: "alerts@hdfcbank.bank.in", label: "HDFC Bank" },
  { pattern: "noreply@slice.bank.in", label: "slice" },
  { pattern: "no-reply@bankofbaroda.bank.in", label: "Bank of Baroda" },
  { pattern: "credit_cards@icici.bank.in", label: "ICICI Bank" },
  // ICICI's sender until about Mar 2026; needed when fetching older mail.
  { pattern: "credit_cards@icicibank.com", label: "ICICI Bank" },
  { pattern: "alerts@yes.bank.in", label: "YES Bank (RCS)" },
];

/**
 * Inserts the email senders once, when email is first connected (not at app
 * start: they only matter with an email account). A pattern the user already
 * has, or removed after seeding, is left alone.
 */
export async function ensureEmailSenderSeeds(): Promise<void> {
  const db = await getDb();
  const done = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM app_kv WHERE key = ?",
    [FLAG]
  );
  if (done) return;
  await db.withTransactionAsync(async () => {
    for (const s of EMAIL_SENDER_SEEDS) {
      await db.runAsync(
        "INSERT OR IGNORE INTO sender_allowlist (id, pattern, label, enabled, channel) VALUES (?, ?, ?, 1, 'EMAIL')",
        [newId(), s.pattern, s.label]
      );
    }
    await db.runAsync(
      "INSERT INTO app_kv (key, value) VALUES (?, '1') ON CONFLICT(key) DO UPDATE SET value = excluded.value",
      [FLAG]
    );
  });
}

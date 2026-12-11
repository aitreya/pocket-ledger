import type { SQLiteDatabase } from "expo-sqlite";
import { newId } from "@/lib/id";

/**
 * One-shot flag so Phase 3 seeding runs exactly once per install — including
 * existing v2 installs whose merchant_routes table is already non-empty (so the
 * seedV2 "only when empty" guard would otherwise skip them). Gating on a flag,
 * not table-emptiness, also means we never re-add seeds the user has since
 * disabled or deleted.
 */
const FLAG = "seed:phase3:done";

/** Seed UPI ID → category (BUSINESS class, exact-VPA routes). Display label included. */
const UPI_SEEDS: { upiId: string; display: string; category: string }[] = [
  { upiId: "swiggy@icici", display: "Swiggy", category: "Food" },
  { upiId: "swiggy@ibl", display: "Swiggy", category: "Food" },
  { upiId: "zomato@axl", display: "Zomato", category: "Food" },
  { upiId: "zomato@hdfcbank", display: "Zomato", category: "Food" },
  { upiId: "ubertrip@hdfcbank", display: "Uber", category: "Transport" },
  { upiId: "uber@razorpay", display: "Uber", category: "Transport" },
  { upiId: "ola@hdfcbank", display: "Ola", category: "Transport" },
  { upiId: "olacabs@kotak", display: "Ola", category: "Transport" },
  { upiId: "rapido@hdfcbank", display: "Rapido", category: "Transport" },
  { upiId: "amazon@apl", display: "Amazon", category: "Shopping" },
  { upiId: "amazon@icici", display: "Amazon", category: "Shopping" },
  { upiId: "flipkart@axisbank", display: "Flipkart", category: "Shopping" },
  { upiId: "flipkart@ybl", display: "Flipkart", category: "Shopping" },
  { upiId: "bigbasket@hdfcbank", display: "BigBasket", category: "Groceries" },
  { upiId: "blinkit@icici", display: "Blinkit", category: "Groceries" },
  { upiId: "grofers@icici", display: "Blinkit", category: "Groceries" },
  { upiId: "zepto@icici", display: "Zepto", category: "Groceries" },
  { upiId: "bookmyshow@icici", display: "BookMyShow", category: "Entertainment" },
  { upiId: "inoxmovies@hdfcbank", display: "INOX", category: "Entertainment" },
  { upiId: "jio@hdfcbank", display: "Jio", category: "Bills" },
  { upiId: "jio@icici", display: "Jio", category: "Bills" },
  { upiId: "airtel@airtel", display: "Airtel", category: "Bills" },
  { upiId: "airtel@axis", display: "Airtel", category: "Bills" },
  { upiId: "netflixinc@ybl", display: "Netflix", category: "Entertainment" },
  { upiId: "spotify@icici", display: "Spotify", category: "Entertainment" },
];

/** Above generic CONTAINS seeds, below any LEARNED route (1000). */
const SEED_PRIORITY = 90;

/**
 * Phase 3 seed: ensures a Transfer category (the P2P / UPI-class default target)
 * and seeds exact-VPA business routes. Idempotent via FLAG; UPI inserts also use
 * OR IGNORE against the unique upi_id index as a second guard. Runs after the v1
 * category seed and the v6 migration (needs categories + the new columns).
 */
export async function seedV3(db: SQLiteDatabase): Promise<void> {
  const done = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM app_kv WHERE key = ?",
    [FLAG]
  );
  if (done) return;

  // Ensure the Transfer category exists (UPI-class PERSONAL default).
  const transfer = await db.getFirstAsync<{ id: string }>(
    "SELECT id FROM categories WHERE name = 'Transfer' COLLATE NOCASE LIMIT 1"
  );
  if (!transfer) {
    await db.runAsync(
      "INSERT INTO categories (id, name, color, icon, created_at) VALUES (?, 'Transfer', ?, ?, ?)",
      [newId(), "#647EBC", "ArrowsLeftRight", Date.now()]
    );
  }

  const cats = await db.getAllAsync<{ id: string; name: string }>(
    "SELECT id, name FROM categories"
  );
  const byName = new Map(cats.map((c) => [c.name.toLowerCase(), c.id]));

  await db.withTransactionAsync(async () => {
    for (const s of UPI_SEEDS) {
      await db.runAsync(
        `INSERT OR IGNORE INTO merchant_routes
           (id, upi_id, match_type, pattern, display_name, category_id, tag_ids,
            upi_class, priority, source, hit_count, last_seen, enabled, note, created_from)
         VALUES (?, ?, 'EXACT', ?, ?, ?, NULL, 'BUSINESS', ?, 'SEED', 0, NULL, 1, NULL, NULL)`,
        [
          newId(),
          s.upiId,
          s.upiId,
          s.display,
          byName.get(s.category.toLowerCase()) ?? null,
          SEED_PRIORITY,
        ]
      );
    }
  });

  await db.runAsync(
    "INSERT OR REPLACE INTO app_kv (key, value) VALUES (?, ?)",
    [FLAG, String(Date.now())]
  );
}

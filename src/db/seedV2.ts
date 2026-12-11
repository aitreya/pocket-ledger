import type { SQLiteDatabase } from "expo-sqlite";
import { newId } from "@/lib/id";

/** Seed merchant routes: pattern (uppercase) → category name (from the v1 seed). */
const SEED_ROUTES: { pattern: string; category: string }[] = [
  { pattern: "SWIGGY", category: "Food" },
  { pattern: "ZOMATO", category: "Food" },
  { pattern: "DOMINOS", category: "Food" },
  { pattern: "BLINKIT", category: "Groceries" },
  { pattern: "ZEPTO", category: "Groceries" },
  { pattern: "BIGBASKET", category: "Groceries" },
  { pattern: "INSTAMART", category: "Groceries" },
  { pattern: "UBER", category: "Transport" },
  { pattern: "OLA", category: "Transport" },
  { pattern: "RAPIDO", category: "Transport" },
  { pattern: "IRCTC", category: "Transport" },
  { pattern: "AMAZON", category: "Shopping" },
  { pattern: "FLIPKART", category: "Shopping" },
  { pattern: "MYNTRA", category: "Shopping" },
  { pattern: "AJIO", category: "Shopping" },
  { pattern: "NETFLIX", category: "Entertainment" },
  { pattern: "SPOTIFY", category: "Entertainment" },
  { pattern: "HOTSTAR", category: "Entertainment" },
  { pattern: "BOOKMYSHOW", category: "Entertainment" },
  { pattern: "JIO", category: "Bills" },
  { pattern: "AIRTEL", category: "Bills" },
  { pattern: "VODAFONE", category: "Bills" },
  { pattern: "ELECTRICITY", category: "Bills" },
  { pattern: "SBILIFE", category: "Bills" },
  { pattern: "LIFE INSURANCE", category: "Bills" },
  { pattern: "PHARMACY", category: "Health" },
  { pattern: "APOLLO", category: "Health" },
  { pattern: "PHARMEASY", category: "Health" },
  { pattern: "SALARY", category: "Income" },
];

/** Seed sender allowlist. `*` is a wildcard; matching is case-insensitive (see prefilter). */
const SEED_ALLOWLIST: { pattern: string; label: string }[] = [
  { pattern: "*HDFCBK", label: "HDFC Bank" },
  { pattern: "*ICICIB", label: "ICICI Bank" },
  { pattern: "*ICICIT", label: "ICICI Bank" },
  { pattern: "*SLCBNK", label: "slice" },
  { pattern: "*BOBTXN", label: "Bank of Baroda" },
  { pattern: "*BOBSMS", label: "Bank of Baroda" },
  { pattern: "*FEDBNK", label: "Federal Bank" },
];

/**
 * Seeds merchant routes + sender allowlist on first run. Idempotent (only seeds
 * when each table is empty). Must run after the v1 category seed — it maps route
 * patterns to category ids by name.
 */
export async function seedV2(db: SQLiteDatabase): Promise<void> {
  const routeCount = await db.getFirstAsync<{ n: number }>(
    "SELECT COUNT(*) AS n FROM merchant_routes"
  );
  if ((routeCount?.n ?? 0) === 0) {
    const cats = await db.getAllAsync<{ id: string; name: string }>(
      "SELECT id, name FROM categories"
    );
    const byName = new Map(cats.map((c) => [c.name.toLowerCase(), c.id]));
    await db.withTransactionAsync(async () => {
      let priority = SEED_ROUTES.length;
      for (const r of SEED_ROUTES) {
        await db.runAsync(
          `INSERT INTO merchant_routes
             (id, match_type, pattern, category_id, tag_ids, priority, source, hit_count, enabled)
           VALUES (?, 'CONTAINS', ?, ?, NULL, ?, 'SEED', 0, 1)`,
          [newId(), r.pattern, byName.get(r.category.toLowerCase()) ?? null, priority--]
        );
      }
    });
  }

  const allowCount = await db.getFirstAsync<{ n: number }>(
    "SELECT COUNT(*) AS n FROM sender_allowlist"
  );
  if ((allowCount?.n ?? 0) === 0) {
    await db.withTransactionAsync(async () => {
      for (const s of SEED_ALLOWLIST) {
        await db.runAsync(
          "INSERT INTO sender_allowlist (id, pattern, label, enabled) VALUES (?, ?, ?, 1)",
          [newId(), s.pattern, s.label]
        );
      }
    });
  }
}

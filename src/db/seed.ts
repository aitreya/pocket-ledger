import type { SQLiteDatabase } from "expo-sqlite";
import { newId } from "@/lib/id";

/**
 * Starter category set inserted on first launch. Colors drive the dashboard
 * chart/legend; icons are Phosphor component names; see lib/categoryPalette.ts.
 */
const STARTER_CATEGORIES: { name: string; color: string; icon: string }[] = [
  { name: "Food", color: "#B16D49", icon: "ForkKnife" },
  { name: "Transport", color: "#0F6F95", icon: "Car" },
  { name: "Groceries", color: "#277750", icon: "ShoppingCart" },
  { name: "Bills", color: "#8268A8", icon: "Receipt" },
  { name: "Shopping", color: "#A95D6A", icon: "ShoppingBag" },
  { name: "Health", color: "#8B4E78", icon: "FirstAid" },
  { name: "Entertainment", color: "#825F0F", icon: "FilmSlate" },
  { name: "Income", color: "#00898B", icon: "HandCoins" },
  { name: "Misc", color: "#6B7280", icon: "DotsThree" },
];

/** Seeds a fresh DB with one default profile + the starter categories. */
export async function seedIfEmpty(db: SQLiteDatabase): Promise<void> {
  const profileCount = await db.getFirstAsync<{ n: number }>(
    "SELECT COUNT(*) AS n FROM profiles"
  );
  if ((profileCount?.n ?? 0) > 0) return;

  const now = Date.now();
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      "INSERT INTO profiles (id, name, is_default, created_at) VALUES (?, ?, 1, ?)",
      [newId(), "Personal", now]
    );
    for (const c of STARTER_CATEGORIES) {
      await db.runAsync(
        "INSERT INTO categories (id, name, color, icon, created_at) VALUES (?, ?, ?, ?, ?)",
        [newId(), c.name, c.color, c.icon, now]
      );
    }
  });
}

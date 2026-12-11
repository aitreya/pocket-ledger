import { getDb } from "@/db/client";
import { newId } from "@/lib/id";
import { bestMerchantMatch } from "@/ingestion/routeMatch";
import type {
  MerchantRoute,
  RouteMatchType,
  RouteSource,
  UpiClass,
} from "@/types";

interface RouteRow {
  id: string;
  upi_id: string | null;
  match_type: RouteMatchType;
  pattern: string;
  display_name: string | null;
  category_id: string | null;
  tag_ids: string | null;
  upi_class: UpiClass | null;
  priority: number;
  source: RouteSource;
  hit_count: number;
  last_seen: number | null;
  enabled: number;
  note: string | null;
  created_from: string | null;
}

const map = (r: RouteRow): MerchantRoute => ({
  id: r.id,
  upiId: r.upi_id,
  matchType: r.match_type,
  pattern: r.pattern,
  displayName: r.display_name,
  categoryId: r.category_id,
  tagIds: r.tag_ids ? r.tag_ids.split(",").filter(Boolean) : [],
  upiClass: r.upi_class,
  priority: r.priority,
  source: r.source,
  hitCount: r.hit_count,
  lastSeen: r.last_seen,
  enabled: r.enabled === 1,
  note: r.note,
  createdFrom: r.created_from,
});

/** LEARNED routes use this priority so a user-taught rule always beats a seed. */
const LEARNED_PRIORITY = 1000;

export async function listRoutes(enabledOnly = false): Promise<MerchantRoute[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<RouteRow>(
    `SELECT * FROM merchant_routes
      ${enabledOnly ? "WHERE enabled = 1" : ""}
      ORDER BY hit_count DESC, priority DESC, pattern COLLATE NOCASE ASC`
  );
  return rows.map(map);
}

export async function getRoute(id: string): Promise<MerchantRoute | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<RouteRow>(
    "SELECT * FROM merchant_routes WHERE id = ?",
    [id]
  );
  return row ? map(row) : null;
}

// --- Matching ---------------------------------------------------------------

/** Priority 1: exact VPA match (enabled). The unique index makes this O(1). */
export async function matchByUpiId(
  upiId: string
): Promise<MerchantRoute | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<RouteRow>(
    "SELECT * FROM merchant_routes WHERE upi_id = ? AND enabled = 1 LIMIT 1",
    [upiId.toLowerCase()]
  );
  return row ? map(row) : null;
}

/** Priorities 3–6: best enabled merchant route for a parsed name (DB-backed). */
export async function matchMerchant(
  merchantNorm: string | null,
  merchantFull: string | null
): Promise<MerchantRoute | null> {
  if (!merchantNorm && !merchantFull) return null;
  const routes = await listRoutes(true);
  return bestMerchantMatch(routes, merchantNorm, merchantFull);
}

/** Reinforces an existing route on a confirmed match: hit_count++ + last_seen=now. */
export async function reinforceRoute(id: string): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    "UPDATE merchant_routes SET hit_count = hit_count + 1, last_seen = ? WHERE id = ?",
    [Date.now(), id]
  );
}

// --- Learning (opt-in upserts) ---------------------------------------------

export interface UpsertUpiRouteInput {
  upiId: string;
  categoryId: string | null;
  tagIds?: string[];
  displayName?: string | null;
  upiClass?: UpiClass | null;
  createdFrom?: string | null;
}

/** Creates/updates an EXACT LEARNED route keyed to a VPA. */
export async function upsertUpiRoute(input: UpsertUpiRouteInput): Promise<void> {
  const db = await getDb();
  const upiId = input.upiId.toLowerCase();
  const csv = (input.tagIds ?? []).join(",") || null;
  const existing = await db.getFirstAsync<{ id: string }>(
    "SELECT id FROM merchant_routes WHERE upi_id = ? LIMIT 1",
    [upiId]
  );
  if (existing) {
    await db.runAsync(
      `UPDATE merchant_routes
          SET category_id = ?, tag_ids = ?, display_name = COALESCE(?, display_name),
              upi_class = COALESCE(?, upi_class), enabled = 1
        WHERE id = ?`,
      [input.categoryId, csv, input.displayName ?? null, input.upiClass ?? null, existing.id]
    );
  } else {
    await db.runAsync(
      `INSERT INTO merchant_routes
         (id, upi_id, match_type, pattern, display_name, category_id, tag_ids,
          upi_class, priority, source, hit_count, last_seen, enabled, note, created_from)
       VALUES (?, ?, 'EXACT', ?, ?, ?, ?, ?, ?, 'LEARNED', 0, NULL, 1, NULL, ?)`,
      [
        newId(),
        upiId,
        upiId,
        input.displayName ?? null,
        input.categoryId,
        csv,
        input.upiClass ?? null,
        LEARNED_PRIORITY,
        input.createdFrom ?? null,
      ]
    );
  }
}

export interface UpsertMerchantRouteInput {
  /** Normalized merchant token, e.g. "SWIGGY". */
  pattern: string;
  categoryId: string | null;
  tagIds?: string[];
  displayName?: string | null;
  matchType?: RouteMatchType;
  createdFrom?: string | null;
}

/** Creates/updates a LEARNED merchant route (CONTAINS by default). */
export async function upsertMerchantRoute(
  input: UpsertMerchantRouteInput
): Promise<void> {
  const db = await getDb();
  const matchType = input.matchType ?? "CONTAINS";
  const pattern = input.pattern.toUpperCase();
  const csv = (input.tagIds ?? []).join(",") || null;
  const existing = await db.getFirstAsync<{ id: string }>(
    "SELECT id FROM merchant_routes WHERE upi_id IS NULL AND pattern = ? AND match_type = ? LIMIT 1",
    [pattern, matchType]
  );
  if (existing) {
    await db.runAsync(
      `UPDATE merchant_routes
          SET category_id = ?, tag_ids = ?, display_name = COALESCE(?, display_name), enabled = 1
        WHERE id = ?`,
      [input.categoryId, csv, input.displayName ?? null, existing.id]
    );
  } else {
    await db.runAsync(
      `INSERT INTO merchant_routes
         (id, upi_id, match_type, pattern, display_name, category_id, tag_ids,
          upi_class, priority, source, hit_count, last_seen, enabled, note, created_from)
       VALUES (?, NULL, ?, ?, ?, ?, ?, NULL, ?, 'LEARNED', 0, NULL, 1, NULL, ?)`,
      [
        newId(),
        matchType,
        pattern,
        input.displayName ?? null,
        input.categoryId,
        csv,
        LEARNED_PRIORITY,
        input.createdFrom ?? null,
      ]
    );
  }
}

// --- Editing ----------------------------------------------------------------

export interface UpdateRouteFields {
  categoryId?: string | null;
  tagIds?: string[];
  matchType?: RouteMatchType;
  pattern?: string;
  displayName?: string | null;
  note?: string | null;
  enabled?: boolean;
}

/** Patches an existing route (used by the Merchant Map edit sheet). */
export async function updateRoute(
  id: string,
  fields: UpdateRouteFields
): Promise<void> {
  const db = await getDb();
  const sets: string[] = [];
  const params: (string | number | null)[] = [];
  if (fields.categoryId !== undefined) {
    sets.push("category_id = ?");
    params.push(fields.categoryId);
  }
  if (fields.tagIds !== undefined) {
    sets.push("tag_ids = ?");
    params.push(fields.tagIds.join(",") || null);
  }
  if (fields.matchType !== undefined) {
    sets.push("match_type = ?");
    params.push(fields.matchType);
  }
  if (fields.pattern !== undefined) {
    sets.push("pattern = ?");
    params.push(fields.pattern);
  }
  if (fields.displayName !== undefined) {
    sets.push("display_name = ?");
    params.push(fields.displayName);
  }
  if (fields.note !== undefined) {
    sets.push("note = ?");
    params.push(fields.note);
  }
  if (fields.enabled !== undefined) {
    sets.push("enabled = ?");
    params.push(fields.enabled ? 1 : 0);
  }
  if (sets.length === 0) return;
  params.push(id);
  await db.runAsync(
    `UPDATE merchant_routes SET ${sets.join(", ")} WHERE id = ?`,
    params
  );
}

export async function setRouteEnabled(
  id: string,
  enabled: boolean
): Promise<void> {
  const db = await getDb();
  await db.runAsync("UPDATE merchant_routes SET enabled = ? WHERE id = ?", [
    enabled ? 1 : 0,
    id,
  ]);
}

export async function deleteRoute(id: string): Promise<void> {
  const db = await getDb();
  await db.runAsync("DELETE FROM merchant_routes WHERE id = ?", [id]);
}

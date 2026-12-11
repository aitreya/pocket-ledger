import type { MerchantRoute, RouteMatchType } from "@/types";
import { normalizeMerchantName } from "./rules/normalize";

const TYPE_RANK: Record<RouteMatchType, number> = {
  EXACT: 3,
  CONTAINS: 2,
  REGEX: 1,
};

/** True if `route` matches the normalized/full merchant strings (norm/full UPPERCASE). */
export function routeMatchesMerchant(
  route: MerchantRoute,
  norm: string,
  full: string,
  rawFull: string
): boolean {
  const p = route.pattern.toUpperCase();
  if (route.matchType === "EXACT") return p === norm || p === full;
  if (route.matchType === "CONTAINS") {
    return (!!full && full.includes(p)) || (!!norm && norm.includes(p));
  }
  try {
    return new RegExp(route.pattern, "i").test(rawFull);
  } catch {
    return false;
  }
}

/**
 * Live rule tester for the Merchant Map editor: would a draft (matchType,
 * pattern) match a sample merchant string? Returns a compile error for an
 * invalid regex rather than throwing.
 */
export function testRoutePattern(
  matchType: RouteMatchType,
  pattern: string,
  sample: string
): { matches: boolean; error: string | null } {
  if (!pattern.trim() || !sample.trim()) return { matches: false, error: null };
  const draft: MerchantRoute = {
    id: "draft",
    upiId: null,
    matchType,
    pattern,
    displayName: null,
    categoryId: null,
    tagIds: [],
    upiClass: null,
    priority: 0,
    source: "LEARNED",
    hitCount: 0,
    lastSeen: null,
    enabled: true,
    note: null,
    createdFrom: null,
  };
  if (matchType === "REGEX") {
    try {
      new RegExp(pattern, "i");
    } catch (e) {
      return { matches: false, error: e instanceof Error ? e.message : "Invalid regex" };
    }
  }
  const norm = (normalizeMerchantName(sample) ?? "").toUpperCase();
  const full = sample.toUpperCase();
  return {
    matches: routeMatchesMerchant(draft, norm, full, sample),
    error: null,
  };
}

/**
 * Pure scorer for the merchant rungs of the match hierarchy. EXACT (on the
 * normalized token or the full string) beats CONTAINS beats REGEX; within a tier,
 * higher priority (LEARNED > SEED) then higher hit_count wins. Routes keyed to a
 * VPA are skipped — they only match via an exact UPI lookup. No DB access, so the
 * priority logic stays unit-testable.
 */
export function bestMerchantMatch(
  routes: MerchantRoute[],
  merchantNorm: string | null,
  merchantFull: string | null
): MerchantRoute | null {
  const norm = (merchantNorm ?? "").toUpperCase();
  const full = (merchantFull ?? "").toUpperCase();
  if (!norm && !full) return null;

  let best: MerchantRoute | null = null;
  let bestScore = -1;
  for (const r of routes) {
    if (r.upiId || !r.enabled) continue;
    if (!routeMatchesMerchant(r, norm, full, merchantFull ?? "")) continue;
    const score =
      TYPE_RANK[r.matchType] * 1_000_000_000 +
      r.priority * 1_000 +
      Math.min(r.hitCount, 999);
    if (score > bestScore) {
      bestScore = score;
      best = r;
    }
  }
  return best;
}

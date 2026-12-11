import { getCategoryIdByName } from "@/dao/categories";
import { matchByUpiId, matchMerchant } from "@/dao/merchantRoutes";
import type { MerchantRoute, ParsedMessage, RouteSource, UpiClass } from "@/types";

/** Which rung of the match hierarchy produced the result (spec §4). */
export type MatchLevel =
  | "UPI_EXACT"
  | "UPI_CLASS"
  | "MERCHANT_EXACT"
  | "MERCHANT_CONTAINS"
  | "MERCHANT_REGEX"
  | "NONE";

export interface CategorizeResult {
  categoryId: string | null;
  tagIds: string[];
  /** The matched route's id (null for a class default or no match). */
  routeId: string | null;
  route: MerchantRoute | null;
  matchedBy: MatchLevel;
  /** Route source when a route matched; null for class-default / none. */
  source: RouteSource | null;
  /** User-facing label from the route (e.g. a person's name for P2P). */
  displayName: string | null;
  upiClass: UpiClass | null;
}

const NONE: CategorizeResult = {
  categoryId: null,
  tagIds: [],
  routeId: null,
  route: null,
  matchedBy: "NONE",
  source: null,
  displayName: null,
  upiClass: null,
};

/** Default category names for UPI-class routing, before any rule is taught. */
const CLASS_DEFAULT_CATEGORY: Partial<Record<UpiClass, string>> = {
  PERSONAL: "Transfer",
  UTILITY: "Bills",
};

function levelForRoute(route: MerchantRoute): MatchLevel {
  if (route.matchType === "EXACT") return "MERCHANT_EXACT";
  if (route.matchType === "CONTAINS") return "MERCHANT_CONTAINS";
  return "MERCHANT_REGEX";
}

function fromRoute(
  route: MerchantRoute,
  matchedBy: MatchLevel,
  fallbackClass: UpiClass | null
): CategorizeResult {
  return {
    categoryId: route.categoryId,
    tagIds: route.tagIds,
    routeId: route.id,
    route,
    matchedBy,
    source: route.source,
    displayName: route.displayName,
    upiClass: route.upiClass ?? fallbackClass,
  };
}

/**
 * Runs the fixed-priority match hierarchy over a parsed message and returns the
 * category/tags to pre-fill plus provenance (which rung matched, the route).
 * Nothing here commits — it only decides what the review card shows.
 *
 *   1. UPI ID exact route (LEARNED or SEED)
 *   2. UPI class default (PERSONAL → Transfer, UTILITY → Bills)
 *   3–6. Merchant route (EXACT > CONTAINS > REGEX; LEARNED > SEED, then hit_count)
 *   7. No match → empty card
 */
export async function categorize(
  parsed: Pick<ParsedMessage, "upiId" | "upiClass" | "merchantNorm" | "merchant">
): Promise<CategorizeResult> {
  const cls = parsed.upiClass ?? null;

  // Priority 1 — exact VPA route.
  if (parsed.upiId) {
    const route = await matchByUpiId(parsed.upiId);
    if (route) return fromRoute(route, "UPI_EXACT", cls);
  }

  // Priority 2 — UPI class default (only PERSONAL / UTILITY have one).
  if (cls) {
    const name = CLASS_DEFAULT_CATEGORY[cls];
    if (name) {
      const categoryId = await getCategoryIdByName(name);
      return {
        categoryId,
        tagIds: [],
        routeId: null,
        route: null,
        matchedBy: "UPI_CLASS",
        source: null,
        displayName: null,
        upiClass: cls,
      };
    }
  }

  // Priority 3–6 — merchant routes.
  const route = await matchMerchant(parsed.merchantNorm, parsed.merchant);
  if (route) return fromRoute(route, levelForRoute(route), cls);

  // Priority 7 — nothing matched.
  return { ...NONE, upiClass: cls };
}

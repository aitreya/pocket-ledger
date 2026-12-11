/**
 * Turns a normalized routing token into a human display label:
 * "SWIGGY" → "Swiggy", "BIG BAZAAR" → "Big Bazaar". Used for route display
 * names when the user hasn't supplied one.
 */
export function prettyMerchant(norm?: string | null): string | null {
  if (!norm) return null;
  const s = norm.trim();
  if (!s) return null;
  return s
    .split(/\s+/)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(" ");
}

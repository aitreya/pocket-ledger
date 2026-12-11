import type { ParsedMessage } from "@/types";
import type { CategorizeResult } from "./categorizer";

/**
 * 0..1 confidence from which fields resolved and how strong the route match was.
 * With the review popup this only governs pre-fill quality and queue ordering,
 * never whether to commit (nothing auto-commits — spec §8).
 */
export function scoreConfidence(
  parsed: ParsedMessage,
  result: CategorizeResult
): number {
  let s = 0;
  if (parsed.amount != null) s += 0.5;
  if (parsed.type != null) s += 0.25;
  if (parsed.merchant) s += 0.15;
  if (parsed.upiId) s += 0.05;

  switch (result.matchedBy) {
    case "UPI_EXACT":
      s += 0.15; // exact VPA is the most reliable signal
      break;
    case "UPI_CLASS":
      s += 0.08; // P2P / utility classification default
      break;
    case "MERCHANT_EXACT":
    case "MERCHANT_CONTAINS":
    case "MERCHANT_REGEX":
      s += result.source === "LEARNED" ? 0.1 : 0.05;
      break;
    case "NONE":
      break;
  }
  return Math.min(1, s);
}

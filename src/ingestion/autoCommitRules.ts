import type { ParsedMessage } from "@/types";

/**
 * Auto-commit eligibility — the "few rules" that decide whether a parsed SMS can
 * skip the Review Popup. A transaction is committed without review ONLY when it
 * carries all three essentials:
 *
 *   • a name/merchant (merchant text, normalized merchant, or a VPA),
 *   • a positive amount,
 *   • a debit/credit type.
 *
 * Anything missing a field always routes to review — incomplete transactions are
 * never auto-committed. Pure (no DB) so it stays trivially unit-testable.
 */
export function isAutoCommittable(parsed: ParsedMessage | null): boolean {
  if (!parsed) return false;
  const hasName = !!(
    parsed.merchant?.trim() ||
    parsed.merchantNorm?.trim() ||
    parsed.upiId?.trim()
  );
  const hasAmount = typeof parsed.amount === "number" && parsed.amount > 0;
  const hasType = parsed.type === "DEBIT" || parsed.type === "CREDIT";
  return hasName && hasAmount && hasType;
}

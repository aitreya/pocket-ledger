import type { ParsedMessage } from "@/types";

/**
 * A parsing rule. Either supply a named-capture `pattern` + `build`, or a custom
 * `parse` function (used by the generic fallback). Rules are tried in registry
 * order; the first whose sender matches (if gated) and that produces an amount wins.
 */
export interface ParseRule {
  id: string;
  bank: string;
  /** Optional gate on the sender header (e.g. /HDFCBK/i). */
  sender?: RegExp;
  pattern?: RegExp;
  build?: (groups: Record<string, string>) => Partial<ParsedMessage>;
  parse?: (body: string) => Partial<ParsedMessage> | null;
}

export const EMPTY_PARSED: ParsedMessage = {
  amount: null,
  type: null,
  merchant: null,
  merchantNorm: null,
  upiId: null,
  upiClass: null,
  accountLast4: null,
  ref: null,
  occurredAt: null,
};

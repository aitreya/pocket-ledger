import type { ParseRule } from "./types";
import { normalizeAmount, normalizeLast4, normalizeMerchant } from "./normalize";

const DEBIT_KW = /\b(debited|spent|sent|paid|purchase|withdrawn|debit)\b/i;
const CREDIT_KW = /\b(credited|received|refund|credit alert)\b/i;

/**
 * Best-effort fallback for messages no bank rule matched. Extracts an amount and
 * a coarse type/merchant so the message still becomes a (low-confidence) review
 * card rather than being dropped. No sender gate — must stay LAST in the registry.
 */
export const genericRules: ParseRule[] = [
  {
    id: "upi-generic-v1",
    bank: "GENERIC",
    parse: (body) => {
      const amountMatch = body.match(
        /(?:Rs\.?|INR|₹)\s*([\d,]+(?:\.\d{1,2})?)/i
      );
      if (!amountMatch) return null;
      const lower = body.toLowerCase();
      const type = DEBIT_KW.test(lower)
        ? "DEBIT"
        : CREDIT_KW.test(lower)
          ? "CREDIT"
          : null;
      const merchantMatch = body.match(
        /\b(?:to|at|towards)\s+([A-Za-z0-9@.&* ]{2,40})/i
      );
      const last4Match = body.match(
        /(?:a\/c|ac|card|ending|xx|x)\s*[*x]*(\d{4})\b/i
      );
      return {
        amount: normalizeAmount(amountMatch[1]),
        type,
        merchant: merchantMatch ? normalizeMerchant(merchantMatch[1]) : null,
        accountLast4: last4Match ? normalizeLast4(last4Match[1]) : null,
      };
    },
  },
];

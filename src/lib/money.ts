import type { TxType } from "@/types";

const RUPEE = "₹"; // ₹
const MINUS = "−"; // − (true minus, aligns better than hyphen)

/** Indian digit grouping: last 3, then groups of 2 (e.g. 1234567 → 12,34,567). */
function groupIndian(intDigits: string): string {
  if (intDigits.length <= 3) return intDigits;
  const last3 = intDigits.slice(-3);
  let rest = intDigits.slice(0, -3);
  const parts: string[] = [];
  while (rest.length > 2) {
    parts.unshift(rest.slice(-2));
    rest = rest.slice(0, -2);
  }
  if (rest.length) parts.unshift(rest);
  return `${parts.join(",")},${last3}`;
}

/** Unsigned currency: ₹12,34,567.00 (always 2 dp, Indian grouping). */
export function formatMoney(amount: number): string {
  const n = Math.abs(amount);
  const [intPart, dec] = n.toFixed(2).split(".");
  return `${RUPEE}${groupIndian(intPart)}.${dec}`;
}

/** Signed currency colored by type: −₹420.00 (DEBIT) / +₹85,000.00 (CREDIT). */
export function formatSigned(amount: number, type: TxType): string {
  const sign = type === "DEBIT" ? MINUS : "+";
  return `${sign}${formatMoney(amount)}`;
}

/** Signs a raw net total (positive → +, negative → −). */
export function formatNet(net: number): string {
  const sign = net < 0 ? MINUS : "+";
  return `${sign}${formatMoney(net)}`;
}

/**
 * How to show paise.
 * - `auto`: only when non-zero (rows, inline).
 * - `never`: round to whole rupees (heroes).
 * - `always`: always show 2 decimals.
 */
export type PaiseMode = "auto" | "never" | "always";

export interface AmountParts {
  symbol: string;
  /** Grouped integer part, e.g. "1,24,500". */
  int: string;
  /** ".50", or "" when hidden. */
  dec: string;
}

/** Splits an amount into display parts (unsigned) for the `<Amount>` component. */
export function amountParts(amount: number, paise: PaiseMode = "auto"): AmountParts {
  const n = Math.abs(amount);
  if (paise === "never") {
    return { symbol: RUPEE, int: groupIndian(Math.round(n).toFixed(0)), dec: "" };
  }
  const [intPart, decPart] = n.toFixed(2).split(".");
  const showDec = paise === "always" || decPart !== "00";
  return { symbol: RUPEE, int: groupIndian(intPart), dec: showDec ? `.${decPart}` : "" };
}

/** Compact unsigned string for UI text: ₹1,24,500 (paise only when non-zero by default). */
export function formatAmount(amount: number, paise: PaiseMode = "auto"): string {
  const p = amountParts(amount, paise);
  return `${p.symbol}${p.int}${p.dec}`;
}

/** Parses the amount input string to a number (0 if empty/invalid). */
export function parseAmount(raw: string): number {
  const n = parseFloat(raw);
  return Number.isFinite(n) ? n : 0;
}

/**
 * Cleans free-form text from the system keyboard into a valid amount string:
 * digits + a single decimal point, max 2 decimals, max 12 integer digits, no
 * leading zeros (keeps a lone "0" and "0.x").
 */
export function sanitizeAmountInput(text: string): string {
  let s = text.replace(/[^0-9.]/g, "");
  const firstDot = s.indexOf(".");
  if (firstDot !== -1) {
    // Keep the first dot, drop the rest, cap decimals to 2.
    const intPart = s.slice(0, firstDot);
    const decPart = s.slice(firstDot + 1).replace(/\./g, "").slice(0, 2);
    s = `${intPart}.${decPart}`;
  }
  s = s.replace(/^0+(?=\d)/, ""); // strip leading zeros, keep "0" / "0.x"
  const [ip, dp] = s.split(".");
  if (ip.length > 12) {
    s = ip.slice(0, 12) + (s.includes(".") ? `.${dp ?? ""}` : "");
  }
  return s;
}

export { RUPEE, MINUS };

/** Indian digit grouping for a sanitized amount being typed: "150000.5" → "1,50,000.5". */
export function groupAmountInput(raw: string): string {
  const [ip, dp] = raw.split(".");
  const digits = ip === "" ? "0" : ip;
  const grouped =
    digits.length <= 3
      ? digits
      : digits.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",") + "," + digits.slice(-3);
  return raw.includes(".") ? `${grouped}.${dp ?? ""}` : grouped;
}

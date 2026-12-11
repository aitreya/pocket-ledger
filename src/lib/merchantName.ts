/**
 * Display-only normalizer for merchant / transaction titles parsed from bank
 * SMS and email. Raw titles stay untouched in the DB; call this at render time.
 */

/** Trailing gateway / legal tokens that carry no meaning for the user. */
export const NOISE_TOKENS: ReadonlySet<string> = new Set([
  "CYBS",
  "PAYU",
  "RAZORPAY",
  "RAZORPAYX",
  "CCAVENUE",
  "BILLDESK",
  "PAYTM",
  "PG",
  "PVT",
  "PRIVATE",
  "LTD",
  "LIMITED",
  "LLP",
  "INDIA",
  "IN",
]);

/** Legal-suffix tokens; a trailing "CO" is only noise right after one of these. */
const LEGAL_TOKENS: ReadonlySet<string> = new Set(["LTD", "PVT", "PRIVATE", "LIMITED"]);

/** Words that stay fully uppercase. */
export const KNOWN_ACRONYMS: ReadonlySet<string> = new Set([
  "BP",
  "HP",
  "HDFC",
  "ICICI",
  "SBI",
  "IRCTC",
  "UPI",
  "ATM",
  "EMI",
  "LIC",
  "KFC",
  "BSNL",
  "NEFT",
  "IMPS",
  "RTGS",
  "ACT",
  "IOCL",
  "BPCL",
  "HPCL",
  "AWS",
  "OTT",
  "PNB",
  "IDFC",
  "BOB",
  "IKEA",
]);

/** Brands with a specific canonical casing. */
export const SPECIAL_CASES: Readonly<Record<string, string>> = {
  DMART: "DMart",
  MCDONALDS: "McDonald's",
  "MCDONALD'S": "McDonald's",
  BOOKMYSHOW: "BookMyShow",
  PHONEPE: "PhonePe",
  MAKEMYTRIP: "MakeMyTrip",
};

const EDGE_PUNCT = /^[\s*\-._/]+|[\s*\-._/]+$/g;
// Numeric ids ("123456") or reference tokens ("Q12345678").
// "/PO3808", "/AB12": a trailing slash segment that carries a digit.
const SLASH_REF = /\/[A-Z0-9]*\d[A-Z0-9]*$/;
const REFERENCE_TOKEN = /^(?:\d{5,}|[A-Z]{1,3}\d{5,})$/;

export function isMostlyUpper(s: string): boolean {
  const letters = s.replace(/[^A-Za-z]/g, "");
  if (letters.length === 0) return false;
  const upper = letters.replace(/[^A-Z]/g, "").length;
  return upper / letters.length > 0.7;
}

function isNoise(tokens: string[], i: number): boolean {
  const t = tokens[i];
  if (NOISE_TOKENS.has(t) || REFERENCE_TOKEN.test(t)) return true;
  return t === "CO" && i > 0 && LEGAL_TOKENS.has(tokens[i - 1]);
}

function capitalize(w: string): string {
  return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
}

function caseSegment(seg: string): string {
  if (!seg) return seg;
  if (SPECIAL_CASES[seg]) return SPECIAL_CASES[seg];
  if (KNOWN_ACRONYMS.has(seg)) return seg;
  if (seg.includes(".")) {
    // Domain-like: first label title-cased, later labels lowercase ("Amazon.in").
    return seg
      .split(".")
      .map((p, i) => (i === 0 ? caseSegment(p) : p.toLowerCase()))
      .join(".");
  }
  return capitalize(seg);
}

function caseToken(token: string): string {
  if (SPECIAL_CASES[token]) return SPECIAL_CASES[token];
  return token
    .split(/([&-])/)
    .map((part) => (part === "&" || part === "-" ? part : caseSegment(part)))
    .join("");
}

export function displayMerchant(raw: string | null | undefined): string {
  if (!raw) return "";
  const collapsed = raw.replace(/\s+/g, " ").trim();
  if (!collapsed) return "";
  if (!isMostlyUpper(collapsed)) return collapsed;

  const cleaned = collapsed.replace(EDGE_PUNCT, "");
  if (!cleaned) return collapsed;

  const original = cleaned.split(" ");
  let tokens = original.slice();
  // A reference glued on with a slash ("LTD/PO3808") is dropped before the
  // noise pass, so the legal suffix in front of it can be trimmed too.
  const last = tokens[tokens.length - 1];
  const slashed = last.replace(SLASH_REF, "");
  if (slashed && slashed !== last) tokens[tokens.length - 1] = slashed;
  while (tokens.length > 1 && isNoise(tokens, tokens.length - 1)) {
    tokens = tokens.slice(0, -1);
    // Trailing punctuation left on the new last token (e.g. "FOO -").
    const last = tokens[tokens.length - 1].replace(EDGE_PUNCT, "");
    if (last) tokens[tokens.length - 1] = last;
    else tokens = tokens.slice(0, -1);
    if (tokens.length === 0) break;
  }
  // Nothing meaningful left: fall back to the original text.
  if (tokens.length === 0 || (tokens.length === 1 && isNoise(tokens, 0))) {
    tokens = original;
  }
  return tokens.map(caseToken).join(" ");
}

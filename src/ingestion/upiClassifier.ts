import type { UpiClass } from "@/types";

/**
 * Known business VPA prefixes (the part before "@"). Lowercase. A prefix that
 * *starts with* one of these also counts (e.g. "swiggyupi", "amazonpay1"), so we
 * keep these as canonical stems. Grows via learned routes, not this list.
 */
const BUSINESS_PREFIXES: string[] = [
  "swiggy",
  "zomato",
  "uber",
  "ubertrip",
  "ola",
  "olacabs",
  "rapido",
  "amazon",
  "amazonpay",
  "flipkart",
  "myntra",
  "ajio",
  "bigbasket",
  "blinkit",
  "grofers",
  "zepto",
  "instamart",
  "dominos",
  "bookmyshow",
  "inoxmovies",
  "netflix",
  "netflixinc",
  "spotify",
  "jio",
  "airtel",
];

/** Utility/biller keywords found anywhere in the prefix → UTILITY. */
const UTILITY_KEYWORDS: string[] = [
  "electricity",
  "power",
  "water",
  "gas",
  "discom",
  "bescom",
  "tsspdcl",
  "msedcl",
  "mseb",
  "bses",
  "adani",
  "tatapower",
  "indane",
  "bharatgas",
  "hpgas",
  "mcgm",
  "bwssb",
];

/** Government keywords found anywhere in the prefix → GOVERNMENT. */
const GOVT_KEYWORDS: string[] = [
  "govt",
  "tax",
  "incometax",
  "gst",
  "municipal",
  "municipality",
  "nagar",
];

/**
 * Google Pay personal handles use these providers exclusively for individuals
 * (the business variants are "okbiz*"). A handle on one of these is a person.
 */
const PERSONAL_PROVIDERS = new Set<string>([
  "oksbi",
  "okaxis",
  "okhdfcbank",
  "okicici",
]);

/**
 * Payment-gateway / dynamic-QR keywords. A VPA built around one of these is
 * per-transaction or per-merchant-QR, so it's a useless learning key — every
 * scan/charge produces a different VPA. Learning should fall back to the
 * merchant name instead.
 */
const AGGREGATOR_KEYWORDS = [
  "razorpay",
  "payu",
  "billdesk",
  "ccavenue",
  "pinelabs",
  "mswipe",
  "ezetap",
  "instamojo",
  "cashfree",
  "worldline",
  "paytmqr",
  "bharatpe",
  "bharatqr",
];

/** Providers used exclusively for Paytm dynamic merchant QRs. */
const AGGREGATOR_PROVIDERS = new Set<string>(["ptys", "pty"]);

/** Splits "name@bank" → ["name", "bank"]; both lowercased. */
export function splitVpa(vpa: string): { prefix: string; provider: string } {
  const at = vpa.indexOf("@");
  if (at <= 0) return { prefix: vpa.toLowerCase(), provider: "" };
  return {
    prefix: vpa.slice(0, at).toLowerCase(),
    provider: vpa.slice(at + 1).toLowerCase(),
  };
}

/**
 * Classifies a VPA without touching the routing table. Order matters: a phone
 * number is a person even if it happens to contain a keyword substring, and a
 * known business stem wins over generic keyword/provider heuristics.
 */
export function classifyUpiId(vpa: string): UpiClass {
  const { prefix, provider } = splitVpa(vpa);
  if (!prefix || !provider) return "UNKNOWN";

  // Phone-number VPA (10-digit, optionally with a 0/91 country prefix) → P2P.
  if (/^\d+$/.test(prefix)) {
    const digits = prefix.replace(/^0+|^91/, "");
    return digits.length >= 10 ? "PERSONAL" : "UNKNOWN";
  }

  if (BUSINESS_PREFIXES.some((b) => prefix.startsWith(b))) return "BUSINESS";
  if (GOVT_KEYWORDS.some((k) => prefix.includes(k))) return "GOVERNMENT";
  if (UTILITY_KEYWORDS.some((k) => prefix.includes(k))) return "UTILITY";

  // Google Pay personal handle (name@oksbi, name@okaxis, …) → P2P.
  if (PERSONAL_PROVIDERS.has(provider)) return "PERSONAL";

  return "UNKNOWN";
}

/**
 * True if a VPA is a payment-gateway or dynamic-QR handle rather than a stable
 * merchant identity. Such VPAs change per transaction, so "learn this exact UPI
 * ID" is worthless — callers should steer learning to the merchant name.
 */
export function isAggregatorVpa(vpa: string): boolean {
  const { prefix, provider } = splitVpa(vpa);
  if (!prefix || !provider) return false;
  if (AGGREGATOR_PROVIDERS.has(provider)) return true;
  return AGGREGATOR_KEYWORDS.some(
    (k) => prefix.includes(k) || provider.includes(k)
  );
}

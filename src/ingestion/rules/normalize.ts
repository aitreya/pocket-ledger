import { parse as parseDateFns } from "date-fns";
import { classifyUpiId } from "@/ingestion/upiClassifier";
import type { ParsedMessage } from "@/types";

/**
 * RCS messages sometimes render text in styled Unicode (e.g. Mathematical
 * Sans-Serif digits/letters) instead of plain ASCII, which a normal `\d`/`[A-Z]`
 * regex won't match. NFKD decomposes those styled forms back to plain ASCII
 * without touching genuinely non-ASCII characters (e.g. the ₹ sign), so it's
 * safe to run on every message before any matching regex sees it.
 */
export function normalizeForMatching(text: string): string {
  return text.normalize("NFKD").replace(ZERO_WIDTH, "");
}

/**
 * Zero-width space/non-joiner/joiner, word joiner and BOM. Emails put them
 * inside numbers ("₹1,\u200C000"), which would split an amount match.
 */
const ZERO_WIDTH = /[\u200B-\u200D\u2060\uFEFF]/g;

/** "1,494.00" / "245.50" / " 308" → number (null if unparseable). */
export function normalizeAmount(raw?: string): number | null {
  if (!raw) return null;
  const n = parseFloat(raw.replace(/,/g, "").replace(/\s/g, ""));
  return Number.isFinite(n) ? n : null;
}

/** "XX8642" / "x3579" / "*6789" → "8642"/"3579"/"6789". */
export function normalizeLast4(raw?: string): string | null {
  if (!raw) return null;
  const digits = raw.replace(/\D/g, "");
  if (!digits) return null;
  return digits.length >= 4 ? digits.slice(-4) : digits;
}

/** Uppercase, collapse spaces, strip a leading gateway prefix (RAZ*, PTM*, …). */
export function normalizeMerchant(raw?: string): string | null {
  if (!raw) return null;
  let s = raw.trim().replace(/\s+/g, " ");
  s = s.replace(/^[A-Za-z]{2,6}\*/, ""); // RAZ*Swiggy → Swiggy, PTM*FLIPKART → FLIPKART
  s = s.replace(/[.\s]+$/, "");
  s = s.toUpperCase();
  return s || null;
}

/** Corporate-suffix / payment noise stripped before picking the routing token. */
const MERCHANT_NOISE =
  /\b(PVT|PRIVATE|LTD|LIMITED|INC|LLP|BV|INDIA|TECHNOLOGIES|TECHNOLOGY|TECH|SERVICES|SOLUTIONS|ENTERPRISES|RETAIL|STORES?|ORDERS?|ONLINE|PAYMENTS?|PAYMENT|RECHARGE)\b/g;

/**
 * Multi-word brands whose name would be wrecked by taking only the first token
 * ("BIG BAZAAR" → "BIG"). Each alias (left) canonicalizes to a stable key
 * (right) so spelling variants unify ("D MART"/"DMART" → "DMART"). Checked
 * longest-alias-first against the cleaned name's prefix.
 */
const BRAND_ALIASES: [string, string][] = [
  ["VISHAL MEGA MART", "VISHAL MEGA MART"],
  ["RELIANCE DIGITAL", "RELIANCE DIGITAL"],
  ["RELIANCE TRENDS", "RELIANCE TRENDS"],
  ["RELIANCE SMART", "RELIANCE SMART"],
  ["RELIANCE FRESH", "RELIANCE FRESH"],
  ["MORE SUPERMARKET", "MORE SUPERMARKET"],
  ["MORE MEGASTORE", "MORE SUPERMARKET"],
  ["CAFE COFFEE DAY", "CAFE COFFEE DAY"],
  ["BARBEQUE NATION", "BARBEQUE NATION"],
  ["SHOPPERS STOP", "SHOPPERS STOP"],
  ["HEALTH AND GLOW", "HEALTH AND GLOW"],
  ["STAR BAZAAR", "STAR BAZAAR"],
  ["PIZZA HUT", "PIZZA HUT"],
  ["BURGER KING", "BURGER KING"],
  ["TACO BELL", "TACO BELL"],
  ["MAX FASHION", "MAX FASHION"],
  ["BIG BAZAAR", "BIG BAZAAR"],
  ["BIGBAZAAR", "BIG BAZAAR"],
  ["TATA CLIQ", "TATA CLIQ"],
  ["TATA NEU", "TATA NEU"],
  ["D MART", "DMART"],
  ["DMART", "DMART"],
];
// Longest alias first so "RELIANCE DIGITAL" matches before a shorter prefix.
BRAND_ALIASES.sort((a, b) => b[0].length - a[0].length);

/** Leading filler words to drop ("THE") or keep-with-next ("SRI", "M/S"). */
const DROP_LEAD = new Set(["THE"]);
const KEEP_LEAD = new Set(["SRI", "SHRI", "MS", "M/S"]);

/** Titles that only ever precede a person's name ("MRS SHANTI DEVI"). */
const PERSON_TITLES = new Set(["MR", "MRS", "MISS", "SMT", "DR", "KUMARI", "KM"]);
/** Every leading title stripped from a person's name, incl. ones shops use too. */
const ANY_TITLE = new Set([...PERSON_TITLES, "SHRI", "SRI", "MS"]);

/**
 * Common Indian surnames. A short payee name ending in one is a person, so it
 * is keyed by the whole name: "AKASH VERMA" and "AKASH SHARMA" must not share
 * a category the way "SWIGGY" and "SWIGGY INSTAMART" should. Names that are
 * also common shop words (RAM, LAL, PAL) are left out on purpose.
 */
const SURNAMES = new Set([
  "AGARWAL", "AGGARWAL", "AGRAWAL", "AHMED", "AHMAD", "ALI", "ANSARI", "ARORA",
  "BANERJEE", "BANSAL", "BHATIA", "BHATT", "BISHT", "BOSE", "CHATTERJEE",
  "CHAUDHARY", "CHAUHAN", "CHOUDHARY", "CHOUDHURY", "DAS", "DEVI", "DIXIT",
  "DUBEY", "DUTTA", "GARG", "GHOSH", "GILL", "GOEL", "GOYAL", "GUPTA",
  "GURJAR", "HUSSAIN", "IYER", "JAIN", "JOSHI", "KAPOOR", "KASHYAP", "KAUR",
  "KHAN", "KHANNA", "KUMAR", "KUMARI", "MALHOTRA", "MAURYA", "MEENA", "MEHTA",
  "MENON", "MISHRA", "MITTAL", "MUKHERJEE", "NAIDU", "NAIR", "NEGI", "NIGAM",
  "NISHAD", "OJHA", "PANDEY", "PATEL", "PATHAK", "PILLAI", "PRAJAPATI",
  "PRASAD", "QURESHI", "RAJPUT", "RAO", "RATHORE", "RAWAT", "REDDY", "SAHU",
  "SAINI", "SANDHU", "SAXENA", "SETHI", "SHAH", "SHAIKH", "SHARMA", "SHEIKH",
  "SHUKLA", "SIDDIQUI", "SIDHU", "SINGH", "SINHA", "SRIVASTAVA", "SRIVASTAV",
  "THAKUR", "TIWARI", "TRIPATHI", "VERMA", "YADAV",
]);

/**
 * A person's name, keyed whole, or null when `tokens` doesn't look like one.
 * Person = a strictly personal title in front, or a known surname at the end
 * of a 2–4 word name. Leading titles are dropped from the key.
 */
function personKey(tokens: string[]): string | null {
  let rest = tokens;
  let person = rest.length > 1 && PERSON_TITLES.has(rest[0]);
  const last = rest[rest.length - 1];
  if (!person && rest.length >= 2 && rest.length <= 4 && SURNAMES.has(last)) {
    person = true;
  }
  if (!person) return null;
  while (rest.length > 1 && ANY_TITLE.has(rest[0])) rest = rest.slice(1);
  return rest.join(" ");
}

/**
 * Aggressive normalization for *routing* (Phase 3): "SWIGGY TECHNOLOGIES PVT
 * LTD*ORDER123" → "SWIGGY". Splits on gateway markers, drops corporate suffixes
 * and any token containing a digit (order/ref IDs). Then: known multi-word
 * brands canonicalize whole; a person's name (title in front or a known surname
 * at the end) is kept whole; a leading filler keeps two tokens; otherwise the
 * first meaningful token wins. Distinct from `normalizeMerchant` (full display
 * name). The learning loop corrects the edge cases this misses.
 */
export function normalizeMerchantName(raw?: string | null): string | null {
  if (!raw) return null;
  let s = raw.toUpperCase().replace(/[*/\\]/g, " ");
  s = s.replace(MERCHANT_NOISE, " ");
  s = s.replace(/\b[A-Z0-9]*\d[A-Z0-9]*\b/g, " "); // drop tokens with a digit (IDs)
  s = s.replace(/[^A-Z0-9 ]/g, " "); // drop stray punctuation
  s = s.replace(/\s+/g, " ").trim();
  let tokens = s.split(" ").filter(Boolean);
  if (tokens.length === 0) return null;

  // Drop a leading "THE" so "THE BODY SHOP" → "BODY SHOP".
  if (tokens.length > 1 && DROP_LEAD.has(tokens[0])) tokens = tokens.slice(1);

  const joined = tokens.join(" ");
  for (const [alias, canon] of BRAND_ALIASES) {
    if (joined === alias || joined.startsWith(alias + " ")) return canon;
  }

  // People are keyed by their whole name, not the first word.
  const person = personKey(tokens);
  if (person) return person;

  // Keep two tokens when the first is a generic lead or too short to identify.
  if (tokens.length > 1 && (KEEP_LEAD.has(tokens[0]) || tokens[0].length <= 2)) {
    return `${tokens[0]} ${tokens[1]}`;
  }
  return tokens[0];
}

const VPA_RE = /\b([a-z0-9][a-z0-9.\-_]{1,}@[a-z]{2,})\b(?!\.[a-z])/gi;

/**
 * A VPA whose handle is partly hidden ("******1234@upi", "XXXXXX1234@ybl").
 * The visible tail is shared by many people, so it must never become a UPI ID.
 */
function isMaskedVpa(body: string, start: number, vpa: string): boolean {
  if (start > 0 && /[*•]/.test(body[start - 1])) return true;
  return /^x{3,}/i.test(vpa);
}

/**
 * First unmasked VPA like "swiggy@icici" / "9876543210@ybl". Excludes
 * email-style domains (dot) and masked handles.
 */
export function extractUpiId(body?: string | null): string | null {
  if (!body) return null;
  for (const m of body.matchAll(VPA_RE)) {
    if (!isMaskedVpa(body, m.index ?? 0, m[1])) return m[1].toLowerCase();
  }
  return null;
}

/**
 * Fills the Phase 3 fields (upiId, upiClass, merchantNorm) onto a core parsed
 * result. Single source of truth so every parse path — bank rule, generic
 * fallback, no-match — carries the same enrichment.
 */
export function enrichParsed(core: ParsedMessage, body: string): ParsedMessage {
  const upiId = extractUpiId(body);
  return {
    ...core,
    upiId,
    upiClass: upiId ? classifyUpiId(upiId) : null,
    merchantNorm: normalizeMerchantName(core.merchant),
  };
}

/**
 * Tries each date-fns format against `raw`, returns epoch ms or null. Month
 * tokens are title-cased first so "28-JUN-26" parses like "28-Jun-26".
 */
export function tryDate(raw: string | undefined, formats: string[]): number | null {
  return tryDateDetailed(raw, formats)?.ts ?? null;
}

/** `tryDate` that also reports which format matched. */
export function tryDateDetailed(
  raw: string | undefined,
  formats: string[]
): { ts: number; format: string } | null {
  if (!raw) return null;
  const cleaned = raw.replace(/\s+/g, " ").trim();
  const candidate = cleaned.replace(/[A-Za-z]{3,}/g, (m) =>
    m.charAt(0).toUpperCase() + m.slice(1).toLowerCase()
  );
  for (const variant of [cleaned, candidate]) {
    for (const fmt of formats) {
      const d = parseDateFns(variant, fmt, new Date());
      if (!Number.isNaN(d.getTime())) return { ts: d.getTime(), format: fmt };
    }
  }
  return null;
}

/** True for a format with a 12-hour clock (`h`/`hh`) but no AM/PM token (`a`). */
export function isAmbiguousHalfDay(format: string): boolean {
  const unquoted = format.replace(/'[^']*'/g, "");
  return /h/.test(unquoted) && !/a/.test(unquoted);
}

const HALF_DAY_MS = 12 * 60 * 60 * 1000;
/** Allowed clock skew between the payment time and the message's received time. */
const HALF_DAY_SKEW_MS = 10 * 60 * 1000;

/**
 * ICICI prints "09:49:49" for 21:49 with no AM/PM. date-fns reads a bare `hh`
 * as AM (12 → 00), so the PM reading is 12 h later. Picks the latest reading
 * that isn't after the received time (allowing a little skew); if both are
 * after it, keeps the AM reading.
 */
export function resolveHalfDay(amTs: number, receivedAt: number): number {
  const pmTs = amTs + HALF_DAY_MS;
  return pmTs <= receivedAt + HALF_DAY_SKEW_MS ? pmTs : amTs;
}

import { quote } from "./tokenize";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** IMAP search date (`10-Dec-2026`), in local time. Callers leave a day of slack. */
export function imapDate(ms: number): string {
  const d = new Date(ms);
  return `${d.getDate()}-${MONTHS[d.getMonth()]}-${d.getFullYear()}`;
}

/**
 * Turns email-allowlist patterns into `FROM` substrings. IMAP `FROM` is a
 * substring match, so each glob is reduced to its longest literal piece
 * (`*@hdfcbank.bank.in` → `@hdfcbank.bank.in`), and a term that contains a
 * shorter one is dropped. The result is a superset of the allowlist; the
 * prefilter still applies the exact patterns afterwards.
 */
export function fromTerms(patterns: string[]): string[] {
  const pieces = new Set<string>();
  for (const p of patterns) {
    const longest = p
      .trim()
      .toLowerCase()
      .split("*")
      .reduce((a, b) => (b.length > a.length ? b : a), "");
    // Too short to narrow anything ("@", "in"): it would match all mail.
    if (longest.length >= 3 && /^[\x20-\x7e]+$/.test(longest)) pieces.add(longest);
  }
  const all = [...pieces];
  return all
    .filter((t) => !all.some((u) => u !== t && t.includes(u)))
    .sort();
}

/** `FROM "a"` or `OR FROM "a" OR FROM "b" FROM "c"` (prefix notation, no parens). */
export function fromCriteria(terms: string[]): string {
  if (terms.length === 0) throw new Error("No email senders to search for.");
  const [first, ...rest] = terms;
  if (rest.length === 0) return `FROM ${quote(first)}`;
  return `OR FROM ${quote(first)} ${fromCriteria(rest)}`;
}

export function searchCriteria(opts: {
  terms: string[];
  minUid?: number | null;
  since?: number | null;
}): string {
  const parts: string[] = [];
  if (opts.minUid != null) parts.push(`UID ${Math.max(1, Math.floor(opts.minUid))}:*`);
  if (opts.since != null) parts.push(`SINCE ${imapDate(opts.since)}`);
  parts.push(fromCriteria(opts.terms));
  return parts.join(" ");
}

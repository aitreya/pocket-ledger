import { kvDelete, kvGet, kvSet } from "@/dao/kv";
import type { ParsedMessage } from "@/types";

/** The user's own name, as banks print it on transfers between their accounts. */
export const OWN_NAME_KEY = "profile:ownName";

export async function getOwnName(): Promise<string | null> {
  const v = await kvGet(OWN_NAME_KEY);
  return v?.trim() ? v.trim() : null;
}

export async function setOwnName(name: string | null): Promise<void> {
  const v = name?.trim();
  if (v) await kvSet(OWN_NAME_KEY, v);
  else await kvDelete(OWN_NAME_KEY);
}

/** Leading titles a bank may print before a name ("MR ASHA VERMA"). */
const TITLES = new Set(["MR", "MRS", "MS", "MISS", "SMT", "SHRI", "SRI", "DR", "KUMARI", "KM"]);

/** "  Mr. Asha  Verma " → "ASHA VERMA": letters only, titles dropped. */
export function nameKey(raw: string | null | undefined): string {
  if (!raw) return "";
  let tokens = raw
    .toUpperCase()
    .replace(/[^A-Z]+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean);
  while (tokens.length > 1 && TITLES.has(tokens[0])) tokens = tokens.slice(1);
  return tokens.join(" ");
}

/**
 * True when the payee/payer named in the message is exactly the user's own
 * name, so it is probably money moving between their own accounts.
 *
 * Only ever a hint: the message still goes to review (never skipped, never
 * auto-added), because a name can't prove it. It must match the whole name,
 * so a family member who shares a surname, or a bank that cuts names short
 * (ICICI prints 8 letters), never matches.
 */
export function isSelfTransfer(
  parsed: Pick<ParsedMessage, "merchant"> | null | undefined,
  ownName: string | null | undefined
): boolean {
  const own = nameKey(ownName);
  if (!own) return false;
  return nameKey(parsed?.merchant) === own;
}

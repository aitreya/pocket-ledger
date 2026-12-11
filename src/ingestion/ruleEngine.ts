import { listEnabledParsingRules } from "@/dao/parsingRules";
import type { ParsedMessage, RuleChannel, TxType, TxTypeMode } from "@/types";
import {
  enrichParsed,
  isAmbiguousHalfDay,
  normalizeAmount,
  normalizeForMatching,
  normalizeLast4,
  normalizeMerchant,
  resolveHalfDay,
  tryDateDetailed,
} from "./rules/normalize";

/** Compile-relevant subset shared by stored rules and seeds. */
export interface RuleSpec {
  id: string;
  label: string;
  senderPattern?: string | null;
  bodyPattern: string;
  flags?: string;
  typeMode: TxTypeMode;
  merchantConst?: string | null;
  dateFormats?: string[];
  /** Defaults to SMS (every rule written before email support is an SMS rule). */
  channel?: RuleChannel;
}

export interface CompiledRule {
  id: string;
  label: string;
  senderRe: RegExp | null;
  bodyRe: RegExp;
  typeMode: TxTypeMode;
  merchantConst: string | null;
  dateFormats: string[];
  channel: RuleChannel;
}

const DEBIT_KW = /\b(debited|spent|sent|paid|purchase|withdrawn|debit)\b/i;
const CREDIT_KW = /\b(credited|received|refund|credit alert)\b/i;

/** Fallback date formats when a rule with a (?<date>) group declares none. */
const DEFAULT_DATE_FORMATS = [
  "dd-MMM-yy",
  "dd/MM/yy",
  "dd-MM-yy",
  "yyyy-MM-dd",
  "dd-MM-yyyy",
  "d-M-yyyy",
];

/** Coarse DEBIT/CREDIT inference from body keywords (for typeMode "AUTO"). */
export function inferType(body: string): TxType | null {
  if (DEBIT_KW.test(body)) return "DEBIT";
  if (CREDIT_KW.test(body)) return "CREDIT";
  return null;
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Allowlist-style glob (`*HDFCBK`), `|`-separated alternatives → one regex.
 * Email rules match the whole address (like the email allowlist), so
 * `alerts@bank.in` can't be satisfied by `alerts@bank.in.evil.example`.
 */
function compileSenderPattern(
  pattern: string | null | undefined,
  anchored = false
): RegExp | null {
  if (!pattern || !pattern.trim()) return null;
  const src = pattern
    .split("|")
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => p.split("*").map(escapeRegex).join(".*"))
    .map((p) => (anchored ? `^(?:${p})$` : p))
    .join("|");
  if (!src) return null;
  return new RegExp(src, "i");
}

/** Compiles a spec, throwing on a bad regex (used by the editor for messages). */
export function compileRuleStrict(spec: RuleSpec): CompiledRule {
  return {
    id: spec.id,
    label: spec.label,
    senderRe: compileSenderPattern(spec.senderPattern, spec.channel === "EMAIL"),
    bodyRe: new RegExp(spec.bodyPattern, spec.flags || "i"),
    typeMode: spec.typeMode,
    merchantConst: spec.merchantConst ?? null,
    dateFormats:
      spec.dateFormats && spec.dateFormats.length
        ? spec.dateFormats
        : DEFAULT_DATE_FORMATS,
    channel: spec.channel ?? "SMS",
  };
}

/** Non-throwing compile — returns null on a bad regex (used at parse time). */
export function compileRule(spec: RuleSpec): CompiledRule | null {
  try {
    return compileRuleStrict(spec);
  } catch {
    return null;
  }
}

/**
 * Parses the (?<date>) group. A 12-hour time with no AM/PM is resolved against
 * the message's received time when one is known.
 */
function extractDate(
  raw: string | undefined,
  formats: string[],
  receivedAt: number | undefined
): number | null {
  const hit = tryDateDetailed(raw, formats);
  if (!hit) return null;
  if (receivedAt != null && isAmbiguousHalfDay(hit.format)) {
    return resolveHalfDay(hit.ts, receivedAt);
  }
  return hit.ts;
}

/** Maps a regex match's named groups → a normalized ParsedMessage. */
function extract(
  rule: CompiledRule,
  match: RegExpExecArray,
  body: string,
  receivedAt?: number
): ParsedMessage {
  const g = match.groups ?? {};
  const type =
    rule.typeMode === "AUTO" ? inferType(body) : (rule.typeMode as TxType);
  return enrichParsed(
    {
      amount: normalizeAmount(g.amount),
      type,
      merchant: g.merchant ? normalizeMerchant(g.merchant) : rule.merchantConst,
      merchantNorm: null,
      upiId: null,
      upiClass: null,
      accountLast4: g.last4 ? normalizeLast4(g.last4) : null,
      ref: g.ref ?? null,
      occurredAt: g.date ? extractDate(g.date, rule.dateFormats, receivedAt) : null,
    },
    body
  );
}

/**
 * Runs a compiled rule against a message. Returns the parsed result only if the
 * sender gate (if any) passes and an amount was captured; otherwise null.
 */
export function runCompiledRule(
  rule: CompiledRule,
  sender: string,
  body: string,
  receivedAt?: number
): ParsedMessage | null {
  if (rule.senderRe && !rule.senderRe.test(sender)) return null;
  const normBody = normalizeForMatching(body);
  let match: RegExpExecArray | null;
  try {
    match = rule.bodyRe.exec(normBody);
  } catch {
    return null; // pathological regex at runtime — skip, don't crash ingestion
  }
  if (!match) return null;
  const parsed = extract(rule, match, normBody, receivedAt);
  return parsed.amount != null ? parsed : null;
}

/** Enabled rules, compiled and in matching order. Bad regexes are skipped. */
export async function getActiveCompiledRules(): Promise<CompiledRule[]> {
  const rules = await listEnabledParsingRules();
  const out: CompiledRule[] = [];
  for (const r of rules) {
    const c = compileRule(r);
    if (c) out.push(c);
  }
  return out;
}

export interface RuleTestResult {
  /** Regex compile error, if any. */
  error: string | null;
  /** Whether the sender gate matched (null = no sender pattern set). */
  senderMatched: boolean | null;
  /** Whether the body regex matched at all. */
  matched: boolean;
  /** Extracted fields (shown even if amount is null, to aid debugging). */
  parsed: ParsedMessage | null;
}

/** Compiles + runs a draft rule against a sample SMS for the live editor preview. */
export function testRule(
  spec: RuleSpec,
  sender: string,
  body: string
): RuleTestResult {
  let compiled: CompiledRule;
  try {
    compiled = compileRuleStrict(spec);
  } catch (e) {
    return {
      error: e instanceof Error ? e.message : "Invalid regex",
      senderMatched: null,
      matched: false,
      parsed: null,
    };
  }
  const senderMatched = compiled.senderRe
    ? compiled.senderRe.test(sender)
    : null;
  const normBody = normalizeForMatching(body);
  let match: RegExpExecArray | null = null;
  try {
    match = compiled.bodyRe.exec(normBody);
  } catch (e) {
    return {
      error: e instanceof Error ? e.message : "Regex execution failed",
      senderMatched,
      matched: false,
      parsed: null,
    };
  }
  return {
    error: null,
    senderMatched,
    matched: match != null,
    parsed: match ? extract(compiled, match, normBody) : null,
  };
}

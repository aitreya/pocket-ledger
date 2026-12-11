import type { Channel, ParsedMessage } from "@/types";
import { ruleAppliesTo } from "./channel";
import { runCompiledRule, type CompiledRule } from "./ruleEngine";
import { genericRules } from "./rules/upiGeneric";
import { enrichParsed, normalizeForMatching } from "./rules/normalize";
import { EMPTY_PARSED } from "./rules/types";

export interface ParseResult {
  parsed: ParsedMessage;
  ruleId: string | null;
}

export interface ParseOptions {
  /** Only rules for this channel (or ANY) are tried. Default SMS. */
  channel?: Channel;
  /** Resolves 12-hour times printed without AM/PM. */
  receivedAt?: number;
  /**
   * Try the loose generic fallback even for email. Off by default: alert
   * senders mostly send non-transactions, so an unmatched email is ignored
   * rather than becoming a noisy review card. Force-parse turns it on.
   */
  allowFallback?: boolean;
}

/**
 * Tries the user/seed rules (already compiled + priority-ordered) for the
 * message's channel first, then the code generic fallback (no sender gate,
 * SMS/notifications only unless forced). First rule yielding an amount wins.
 * No match → all-null result.
 */
export function parseMessage(
  sender: string,
  body: string,
  rules: CompiledRule[],
  opts: ParseOptions = {}
): ParseResult {
  const channel = opts.channel ?? "SMS";
  const normBody = normalizeForMatching(body);
  for (const rule of rules) {
    if (!ruleAppliesTo(rule.channel, channel)) continue;
    const parsed = runCompiledRule(rule, sender, normBody, opts.receivedAt);
    if (parsed && parsed.amount != null) {
      return { parsed: { ...EMPTY_PARSED, ...parsed }, ruleId: rule.id };
    }
  }
  const useFallback = opts.allowFallback ?? channel !== "EMAIL";
  // Last resort: the hard-coded loose UPI fallback (uses multiple regexes, so it
  // stays in code rather than as a single-pattern declarative rule).
  if (useFallback) {
    for (const rule of genericRules) {
      const partial = rule.parse ? rule.parse(normBody) : null;
      if (partial && partial.amount != null) {
        return {
          parsed: enrichParsed({ ...EMPTY_PARSED, ...partial }, normBody),
          ruleId: rule.id,
        };
      }
    }
  }
  // No rule matched — still enrich so a VPA-only message keeps its UPI ID.
  return { parsed: enrichParsed({ ...EMPTY_PARSED }, normBody), ruleId: null };
}

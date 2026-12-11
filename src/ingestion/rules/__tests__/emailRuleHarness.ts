import { EMAIL_PARSING_RULES } from "@/db/seedEmailRules";
import { parseMessage } from "@/ingestion/parser";
import { compileRuleStrict } from "@/ingestion/ruleEngine";
import type { ParsedMessage } from "@/types";
import { loadFixture } from "@/ingestion/email/__tests__/fixtures";

/** The seeded email rules, compiled in seed order. */
export const EMAIL_RULES = EMAIL_PARSING_RULES.map((r) => compileRuleStrict(r));

/** Local wall-clock time, as the device (and date-fns) reads bank timestamps. */
export const local = (y: number, mo: number, d: number, h = 0, mi = 0, s = 0) =>
  new Date(y, mo - 1, d, h, mi, s).getTime();

/** Parses a fixture as the pipeline does for an email (no generic fallback). */
export function parseFixture(file: string, receivedAt?: number) {
  const f = loadFixture(file);
  const result = parseMessage(f.sender, f.text, EMAIL_RULES, {
    channel: "EMAIL",
    receivedAt: receivedAt ?? f.date,
  });
  return { fixture: f, ...result };
}

export interface Expected {
  rule: string;
  amount: number;
  type: "DEBIT" | "CREDIT";
  merchant: string | null;
  last4: string | null;
  ref: string | null;
  occurredAt: number;
  receivedAt?: number;
}

/** One `it` per fixture asserting the rule that matched and every parsed field. */
export function describeEmailRules(cases: Record<string, Expected>): void {
  for (const [file, e] of Object.entries(cases)) {
    it(`${file} → ${e.rule}`, () => {
      const { parsed, ruleId } = parseFixture(file, e.receivedAt);
      expect(ruleId).toBe(e.rule);
      expect(parsed).toMatchObject<Partial<ParsedMessage>>({
        amount: e.amount,
        type: e.type,
        merchant: e.merchant,
        accountLast4: e.last4,
        ref: e.ref,
        occurredAt: e.occurredAt,
        // Every surveyed alert masks the VPA or has none: never a UPI ID.
        upiId: null,
      });
    });
  }
}

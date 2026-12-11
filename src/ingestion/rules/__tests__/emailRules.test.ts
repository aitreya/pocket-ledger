/// <reference types="jest" />
import { EMAIL_PARSING_RULES } from "@/db/seedEmailRules";
import { parseMessage } from "@/ingestion/parser";
import { allFixtures } from "@/ingestion/email/__tests__/fixtures";
import { EMAIL_RULES, local, parseFixture } from "./emailRuleHarness";

/** Look-alikes and the transfer templates (S5, S6, I3) that must never parse. */
const isRejected = (template: string) =>
  template.startsWith("NEG-") || ["S5", "S6", "I3"].includes(template);
const fixtures = allFixtures();

describe("email rule set", () => {
  it("has 17 email-only rules with unique ids", () => {
    expect(EMAIL_PARSING_RULES).toHaveLength(17);
    expect(new Set(EMAIL_PARSING_RULES.map((r) => r.id)).size).toBe(17);
    expect(EMAIL_RULES.every((r) => r.channel === "EMAIL")).toBe(true);
  });

  it("every rule matches at least one real fixture", () => {
    const hit = new Set(
      fixtures.filter((f) => !isRejected(f.template)).map((f) => parseFixture(f.file).ruleId)
    );
    expect(EMAIL_PARSING_RULES.map((r) => r.id).filter((id) => !hit.has(id))).toEqual([]);
  });

  it.each(fixtures.filter((f) => isRejected(f.template)).map((f) => [f.file]))(
    "%s matches no rule, even without the prefilter",
    (file) => {
      const { ruleId, parsed } = parseFixture(file);
      expect(ruleId).toBeNull();
      expect(parsed.amount).toBeNull();
    }
  );

  it("never runs on SMS", () => {
    for (const f of fixtures) {
      const { ruleId } = parseMessage(f.sender, f.text, EMAIL_RULES, {
        channel: "SMS",
        receivedAt: f.date,
      });
      expect(ruleId ?? "").not.toMatch(/^email-/);
    }
  });

  it("matches the whole sender address, so look-alike addresses don't parse", () => {
    const f = parseFixture("H5-hdfc-upi-debit.eml").fixture;
    const parse = (sender: string) =>
      parseMessage(sender, f.text, EMAIL_RULES, { channel: "EMAIL" }).ruleId;
    expect(parse("ALERTS@hdfcbank.bank.in")).toBe("email-hdfc-upi-debit-v1");
    expect(parse("alerts@hdfcbank.bank.in.evil.example")).toBeNull();
    expect(parse("fake-alerts@hdfcbank.bank.in")).toBeNull();
    expect(parse("someone@example.com")).toBeNull();
  });
});

describe("variants the fixtures don't show", () => {
  const run = (sender: string, text: string, receivedAt?: number) =>
    parseMessage(sender, text, EMAIL_RULES, { channel: "EMAIL", receivedAt });

  it("reads amounts with thousands separators", () => {
    const r = run(
      "alerts@hdfcbank.bank.in",
      "We would like to inform you that Rs. 12,456.50 has been debited from your HDFC Bank Credit Card ending 1111 towards AMAZON.IN on 5 Dec, 2026 at 08:01:10."
    );
    expect(r.parsed).toMatchObject({ amount: 12456.5, merchant: "AMAZON.IN", occurredAt: local(2026, 12, 5, 8, 1, 10) });
  });

  it("keeps an unmasked VPA as the UPI ID and works without a payee name", () => {
    const r = run(
      "alerts@hdfcbank.bank.in",
      "Rs.90.00 is debited from your account ending 2222 towards VPA shop.owner@okaxis on 14-11-26.\nUPI transaction reference no.: 123456789012."
    );
    expect(r.ruleId).toBe("email-hdfc-upi-debit-v1");
    expect(r.parsed).toMatchObject({ amount: 90, merchant: null, upiId: "shop.owner@okaxis", ref: "123456789012" });
  });

  it("reads YES BANK times in upper-case AM/PM", () => {
    const r = run(
      "alerts@yes.bank.in",
      "INR 1,050.00 has been spent on your YES BANK Credit Card ending with 1212 at SOME CAFE on 09-12-2026 at 07:05:00 AM. Avl Bal INR 1.00."
    );
    expect(r.parsed).toMatchObject({ amount: 1050, merchant: "SOME CAFE", occurredAt: local(2026, 12, 9, 7, 5, 0) });
  });

  it("reads an ICICI spend from the old sender domain with a payee containing '*'", () => {
    const r = run(
      "credit_cards@icicibank.com",
      "Your ICICI Bank Credit Card XX7777 has been used for a transaction of INR 1,299.00 on Mar 3, 2026 at 11:15:00. Info: ABC*Some Store.\nThe Available Credit Limit on your card is INR 2,58117.18",
      local(2026, 3, 3, 23, 20, 0)
    );
    expect(r.parsed).toMatchObject({
      amount: 1299,
      merchant: "SOME STORE",
      occurredAt: local(2026, 3, 3, 23, 15, 0),
    });
  });
});

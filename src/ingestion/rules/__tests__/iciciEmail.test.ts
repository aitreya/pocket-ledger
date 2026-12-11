/// <reference types="jest" />
import { describeEmailRules, local, parseFixture } from "./emailRuleHarness";

describe("ICICI email rules (catalog §2.4)", () => {
  describeEmailRules({
    // Printed "01:02:04" with no AM/PM; the email was sent at 13:02:13.
    "I1-icici-cc-spend.eml": {
      rule: "email-icici-cc-spend-v1",
      amount: 349,
      type: "DEBIT",
      merchant: "EXAMPLE STORE IN",
      last4: "7777",
      ref: null,
      receivedAt: local(2026, 11, 26, 13, 2, 13),
      occurredAt: local(2026, 11, 26, 13, 2, 4),
    },
    // Printed "09:49:49"; sent at 21:50:11. The RRN sits inside "Info: UPI-…".
    "I1u-icici-cc-upi-spend.eml": {
      rule: "email-icici-cc-spend-v1",
      amount: 150,
      type: "DEBIT",
      merchant: "COFFEE H", // ICICI truncates UPI payees
      last4: "8888",
      ref: "500000000001",
      receivedAt: local(2025, 9, 30, 21, 50, 11),
      occurredAt: local(2025, 9, 30, 21, 49, 49),
    },
    "I2-icici-cc-reversal.eml": {
      rule: "email-icici-cc-reversal-v1",
      amount: 499.5,
      type: "CREDIT",
      merchant: "ICICI CARD REVERSAL",
      last4: "7777",
      ref: null,
      occurredAt: local(2026, 6, 4),
    },
  });

  it("keeps a morning ICICI spend in the morning", () => {
    const { parsed } = parseFixture("I1-icici-cc-spend.eml", local(2026, 11, 26, 1, 5, 0));
    expect(parsed.occurredAt).toBe(local(2026, 11, 26, 1, 2, 4));
  });

  it("never reads the Available Credit Limit as the amount", () => {
    const { parsed } = parseFixture("I1-icici-cc-spend.eml");
    expect(parsed.amount).toBe(349);
  });
});

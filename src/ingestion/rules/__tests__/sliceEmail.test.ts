/// <reference types="jest" />
import { describeEmailRules, local } from "./emailRuleHarness";

describe("slice email rules (catalog §2.2)", () => {
  describeEmailRules({
    "S1-slice-cc-upi-spend.eml": {
      rule: "email-slice-cc-spend-v1",
      amount: 250,
      type: "DEBIT",
      merchant: "EXAMPLE FUEL STATION",
      last4: "5151",
      ref: "400000000002",
      occurredAt: local(2026, 12, 8),
    },
    "S2-slice-upi-debit.eml": {
      rule: "email-slice-upi-debit-v1",
      amount: 120,
      type: "DEBIT",
      merchant: "JOHN DOE",
      last4: "4444",
      ref: "400000000001",
      occurredAt: local(2026, 12, 4),
    },
    "S3-slice-upi-credit.eml": {
      rule: "email-slice-upi-credit-v1",
      amount: 200, // not the ₹1,234.56 balance on the same line
      type: "CREDIT",
      merchant: "JANE DOE",
      last4: "4444",
      ref: "600000000003",
      occurredAt: local(2026, 11, 23),
    },
    "S4-slice-credit.eml": {
      rule: "email-slice-credit-v1",
      amount: 75.25,
      type: "CREDIT",
      merchant: "EXAMPLE LENDER",
      last4: "4444",
      ref: "600000000004",
      occurredAt: local(2026, 12, 3),
    },
  });
});

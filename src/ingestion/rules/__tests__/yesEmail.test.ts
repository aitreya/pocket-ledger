/// <reference types="jest" />
import { describeEmailRules, local } from "./emailRuleHarness";

describe("YES BANK email rules (catalog §2.5)", () => {
  describeEmailRules({
    "Y1-yes-cc-spend.eml": {
      rule: "email-yes-cc-spend-v1",
      amount: 180,
      type: "DEBIT",
      merchant: "EXAMPLE", // "UPI_" prefix dropped
      last4: "1212",
      ref: null,
      occurredAt: local(2026, 12, 9, 21, 33, 46), // "09:33:46 pm"
    },
  });
});

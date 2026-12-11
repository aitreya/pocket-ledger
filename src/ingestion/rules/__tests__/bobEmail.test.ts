/// <reference types="jest" />
import { describeEmailRules, local } from "./emailRuleHarness";

describe("Bank of Baroda email rules (catalog §2.3)", () => {
  describeEmailRules({
    "B1-bob-world-transfer.eml": {
      rule: "email-bob-world-transfer-v1",
      amount: 2500,
      type: "DEBIT",
      merchant: "BOB WORLD TRANSFER",
      last4: "5555", // the source account, not the destination
      ref: "670000000001",
      occurredAt: local(2026, 12, 2),
    },
    "B2-bob-world-neft.eml": {
      rule: "email-bob-world-neft-v1",
      amount: 1500,
      type: "DEBIT",
      merchant: "ALEX",
      last4: null,
      ref: "BARBT26300000001",
      occurredAt: local(2026, 11, 4),
    },
  });
});

/// <reference types="jest" />
import { describeEmailRules, local } from "./emailRuleHarness";

describe("HDFC email rules (catalog §2.1)", () => {
  describeEmailRules({
    "H1-hdfc-cc-spend.eml": {
      rule: "email-hdfc-cc-spend-v1",
      amount: 456,
      type: "DEBIT",
      merchant: "EXAMPLESTORE", // "RAZ*" aggregator prefix dropped
      last4: "1111",
      ref: null,
      occurredAt: local(2026, 12, 5, 20, 41, 10),
    },
    "H2-hdfc-cc-spend-old.eml": {
      rule: "email-hdfc-cc-spend-old-v1",
      amount: 133,
      type: "DEBIT",
      merchant: "EXAMPLEFOOD",
      last4: "1111",
      ref: null, // the authorization code is not a UPI ref
      occurredAt: local(2026, 7, 6, 17, 49, 48),
    },
    "H3-hdfc-cc-no-otp.eml": {
      rule: "email-hdfc-card-no-otp-v1",
      amount: 199,
      type: "DEBIT",
      merchant: "EXAMPLESTREAM",
      last4: "1111",
      ref: null,
      occurredAt: local(2026, 6, 10, 9, 11, 32),
    },
    "H4-hdfc-debit-card.eml": {
      rule: "email-hdfc-debit-card-v1",
      amount: 1234.56,
      type: "DEBIT",
      merchant: "EXAMPLE EDU IN",
      last4: "3333",
      ref: null,
      occurredAt: local(2026, 6, 12, 12, 44, 53),
    },
    "H5-hdfc-upi-debit.eml": {
      rule: "email-hdfc-upi-debit-v1",
      amount: 250,
      type: "DEBIT",
      merchant: "JOHN DOE", // from "(JOHN DOE)": the VPA is masked
      last4: "2222",
      ref: "100000000005",
      occurredAt: local(2026, 11, 14),
    },
    "H6-hdfc-upi-credit.eml": {
      rule: "email-hdfc-upi-credit-v1",
      amount: 1500,
      type: "CREDIT",
      merchant: "JANE DOE",
      last4: "2222",
      ref: "100000000006",
      occurredAt: local(2026, 12, 7),
    },
    "H7-hdfc-nach-debit.eml": {
      rule: "email-hdfc-mandate-debit-v1",
      amount: 1000,
      type: "DEBIT",
      merchant: "EXAMPLE CLEARING CORP LTD/PO0001",
      last4: "2222",
      ref: null, // UMRN is per mandate, not per debit
      occurredAt: local(2026, 12, 1),
    },
    "H8-hdfc-cash-deposit.eml": {
      rule: "email-hdfc-account-credit-v1",
      amount: 5000,
      type: "CREDIT",
      merchant: "CASH DEPOSIT MACHINE",
      last4: "2222",
      ref: null,
      occurredAt: local(2026, 12, 10, 17, 12, 50),
    },
  });
});

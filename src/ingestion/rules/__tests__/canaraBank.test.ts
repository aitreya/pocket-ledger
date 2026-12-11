/// <reference types="jest" />
import { parseMessage } from "@/ingestion/parser";
import { compileRule, type CompiledRule } from "@/ingestion/ruleEngine";
import {
  CANARA_BANK_RULES,
  CANARA_UPI_DEBIT_RULE,
  CANARA_DEBIT_RULE,
  CANARA_CREDIT_WITH_SENDER_RULE,
  CANARA_CREDIT_RULE,
} from "@/db/seedCanaraBank";

// Compile the seed rules the same way the app does at runtime.
const rules: CompiledRule[] = CANARA_BANK_RULES.flatMap((r) => {
  const c = compileRule(r);
  return c ? [c] : [];
});
const parse = (sender: string, body: string) => parseMessage(sender, body, rules);

describe("Canara Bank rules compile", () => {
  it("compiles every seed rule", () => {
    for (const r of CANARA_BANK_RULES) {
      expect(compileRule(r)).not.toBeNull();
    }
  });
});

describe("Canara Bank UPI debit", () => {
  const sender = "AD-CANBNK";

  it("parses a UPI debit to a merchant with ref", () => {
    const { parsed, ruleId } = parse(
      sender,
      "Rs.23.00 paid thru A/C XX1234 on 08-8-25 16:41:00 to BMTC BUS KA57F6, UPI Ref 123456789012"
    );
    expect(ruleId).toBe(CANARA_UPI_DEBIT_RULE.id);
    expect(parsed.amount).toBe(23);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.accountLast4).toBe("1234");
    expect(parsed.merchant).toBe("BMTC BUS KA57F6");
    expect(parsed.ref).toBe("123456789012");
    expect(parsed.occurredAt).not.toBeNull();
  });

  it("parses a UPI debit to a merchant without ref", () => {
    const { parsed, ruleId } = parse(
      sender,
      "Rs.150.50 paid thru A/c XX5678 on 15-12-2025 09:30:15 to SWIGGY."
    );
    expect(ruleId).toBe(CANARA_UPI_DEBIT_RULE.id);
    expect(parsed.amount).toBe(150.5);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.accountLast4).toBe("5678");
    expect(parsed.merchant).toBe("SWIGGY");
    expect(parsed.occurredAt).not.toBeNull();
  });
});

describe("Canara Bank generic debit", () => {
  const sender = "AD-CANARA";

  it("parses a generic debit", () => {
    const { parsed, ruleId } = parse(
      sender,
      "INR 50.00 has been DEBITED from A/C XX1234 on 08-8-25 16:41:00."
    );
    expect(ruleId).toBe(CANARA_DEBIT_RULE.id);
    expect(parsed.amount).toBe(50);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.accountLast4).toBe("1234");
    expect(parsed.merchant).toBe("Canara Bank Debit");
    expect(parsed.occurredAt).not.toBeNull();
  });
});

describe("Canara Bank credit with sender", () => {
  const sender = "AD-CANBNK";

  it("parses a mutual fund redemption credit", () => {
    const { parsed, ruleId } = parse(
      sender,
      "INR 50,000.00 has been CREDITED to A/C XX1234 by Sender AXIS MUTUAL FUND REDEMPTION PO, IFSC UTIB0000123"
    );
    expect(ruleId).toBe(CANARA_CREDIT_WITH_SENDER_RULE.id);
    expect(parsed.amount).toBe(50000);
    expect(parsed.type).toBe("CREDIT");
    expect(parsed.accountLast4).toBe("1234");
    expect(parsed.merchant).toBe("AXIS MUTUAL FUND REDEMPTION PO");
  });
});

describe("Canara Bank generic credit", () => {
  const sender = "AD-CANBNK";

  it("parses a generic credit", () => {
    const { parsed, ruleId } = parse(
      sender,
      "INR 2,500.00 has been CREDITED to A/C XX1234 on 08-8-25."
    );
    expect(ruleId).toBe(CANARA_CREDIT_RULE.id);
    expect(parsed.amount).toBe(2500);
    expect(parsed.type).toBe("CREDIT");
    expect(parsed.accountLast4).toBe("1234");
    expect(parsed.merchant).toBe("Canara Bank Credit");
    expect(parsed.occurredAt).not.toBeNull();
  });
});

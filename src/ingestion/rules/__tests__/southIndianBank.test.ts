/// <reference types="jest" />
import { parseMessage } from "@/ingestion/parser";
import { compileRule, type CompiledRule } from "@/ingestion/ruleEngine";
import {
  SOUTHINDIAN_BANK_RULES,
  SOUTHINDIAN_UPI_DEBIT_RULE,
  SOUTHINDIAN_UPI_CREDIT_RULE,
  SOUTHINDIAN_UPI_DEBIT_SIMPLE_RULE,
  SOUTHINDIAN_UPI_CREDIT_SIMPLE_RULE,
  SOUTHINDIAN_CARD_SPEND_RULE,
  SOUTHINDIAN_ATM_WITHDRAWAL_RULE,
  SOUTHINDIAN_DEBIT_RULE,
} from "@/db/seedsouthIndianBank";

// Compile the seed rules the same way the app does at runtime.
const rules: CompiledRule[] = SOUTHINDIAN_BANK_RULES.flatMap((r) => {
  const c = compileRule(r);
  return c ? [c] : [];
});
const parse = (sender: string, body: string) => parseMessage(sender, body, rules);

describe("South Indian Bank rules compile", () => {
  it("compiles every seed rule", () => {
    for (const r of SOUTHINDIAN_BANK_RULES) {
      expect(compileRule(r)).not.toBeNull();
    }
  });
});

describe("South Indian Bank UPI debit", () => {
  const sender = "AD-SIBSMS";

  it("parses a detailed UPI debit to a merchant", () => {
    const { parsed, ruleId } = parse(
      sender,
      "Dear Customer, Rs.500.00 has been debited from your A/c XX1234 on 20-08-25 12:13:23 by UPI transaction. Info: UPI/paytm/523273398527/SWIGGY on 20-08-25 12:13:23. Bal:Rs.10000.00"
    );
    expect(ruleId).toBe(SOUTHINDIAN_UPI_DEBIT_RULE.id);
    expect(parsed.amount).toBe(500);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.accountLast4).toBe("1234");
    expect(parsed.ref).toBe("523273398527");
    expect(parsed.merchant).toBe("SWIGGY");
    expect(parsed.occurredAt).not.toBeNull();
  });
});

describe("South Indian Bank UPI credit", () => {
  const sender = "CP-SIBSMS";

  it("parses a detailed UPI credit from a sender", () => {
    const { parsed, ruleId } = parse(
      sender,
      "Dear Customer, Rs.500.00 has been credited to your A/c XX1234 on 20-08-25 12:13:23 by UPI transfer. Info: UPI/paytm/523273398527/JOHN DOE on 20-08-25 12:13:23. Bal:Rs.12000.00"
    );
    expect(ruleId).toBe(SOUTHINDIAN_UPI_CREDIT_RULE.id);
    expect(parsed.amount).toBe(500);
    expect(parsed.type).toBe("CREDIT");
    expect(parsed.accountLast4).toBe("1234");
    expect(parsed.ref).toBe("523273398527");
    expect(parsed.merchant).toBe("JOHN DOE");
    expect(parsed.occurredAt).not.toBeNull();
  });
});

describe("South Indian Bank UPI debit simple", () => {
  const sender = "SIBSMS-S";

  it("parses a simple UPI debit to a VPA", () => {
    const { parsed, ruleId } = parse(
      sender,
      "Rs.500.00 debited from A/c XX1234 on 20-08-25 12:13:23 via UPI to merchant@upi. Ref:523273398527. Bal:Rs.10000.00"
    );
    expect(ruleId).toBe(SOUTHINDIAN_UPI_DEBIT_SIMPLE_RULE.id);
    expect(parsed.amount).toBe(500);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.accountLast4).toBe("1234");
    expect(parsed.ref).toBe("523273398527");
    expect(parsed.merchant).toBe("MERCHANT@UPI");
    expect(parsed.occurredAt).not.toBeNull();
  });
});

describe("South Indian Bank UPI credit simple", () => {
  const sender = "SIBBANK";

  it("parses a simple UPI credit from a VPA", () => {
    const { parsed, ruleId } = parse(
      sender,
      "Rs.500.00 credited to A/c XX1234 on 20-08-25 12:13:23 via UPI from sender@upi. Ref:523273398527. Bal:Rs.12000.00"
    );
    expect(ruleId).toBe(SOUTHINDIAN_UPI_CREDIT_SIMPLE_RULE.id);
    expect(parsed.amount).toBe(500);
    expect(parsed.type).toBe("CREDIT");
    expect(parsed.accountLast4).toBe("1234");
    expect(parsed.ref).toBe("523273398527");
    expect(parsed.merchant).toBe("SENDER@UPI");
    expect(parsed.occurredAt).not.toBeNull();
  });
});

describe("South Indian Bank card spend", () => {
  const sender = "SIBSMS";

  it("parses a card spend transaction", () => {
    const { parsed, ruleId } = parse(
      sender,
      "Rs.500.00 spent on card XX1234 at AMAZON on 20-08-25 12:13:23. Bal:Rs.1000.00"
    );
    expect(ruleId).toBe(SOUTHINDIAN_CARD_SPEND_RULE.id);
    expect(parsed.amount).toBe(500);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.accountLast4).toBe("1234");
    expect(parsed.merchant).toBe("AMAZON");
    expect(parsed.occurredAt).not.toBeNull();
  });
});

describe("South Indian Bank ATM withdrawal", () => {
  const sender = "SOUTHINDIANBANK";

  it("parses an ATM withdrawal transaction", () => {
    const { parsed, ruleId } = parse(
      sender,
      "Rs.5000.00 withdrawn from A/c XX1234 through ATM on 20-08-25 12:13:23. Bal:Rs.1000.00"
    );
    expect(ruleId).toBe(SOUTHINDIAN_ATM_WITHDRAWAL_RULE.id);
    expect(parsed.amount).toBe(5000);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.accountLast4).toBe("1234");
    expect(parsed.merchant).toBe("ATM");
    expect(parsed.occurredAt).not.toBeNull();
  });
});

describe("South Indian Bank generic debit", () => {
  const sender = "SIBSMS";

  it("parses a generic debit transaction", () => {
    const { parsed, ruleId } = parse(
      sender,
      "DEBIT:Rs.983.75 AMAZON SHOPPING Bal:Rs.79184.67 A/c XX1234 on 20-08-25 12:13:23"
    );
    expect(ruleId).toBe(SOUTHINDIAN_DEBIT_RULE.id);
    expect(parsed.amount).toBe(983.75);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.accountLast4).toBe("1234");
    expect(parsed.merchant).toBe("AMAZON SHOPPING");
    expect(parsed.occurredAt).not.toBeNull();
  });
});

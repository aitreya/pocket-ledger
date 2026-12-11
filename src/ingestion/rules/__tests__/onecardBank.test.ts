/// <reference types="jest" />
import { parseMessage } from "@/ingestion/parser";
import { compileRule, type CompiledRule } from "@/ingestion/ruleEngine";
import {
  ONECARD_BANK_RULES,
  ONECARD_BOOKING_TRANSACTION_RULE,
  ONECARD_FUEL_RULE,
  ONECARD_SPENT_RULE,
} from "@/db/seedOneCardBank";

// Compile the seed rules the same way the app does at runtime.
const rules: CompiledRule[] = ONECARD_BANK_RULES.flatMap((r) => {
  const c = compileRule(r);
  return c ? [c] : [];
});

const parse = (sender: string, body: string) => parseMessage(sender, body, rules);

describe("OneCard rules compile", () => {
  it("compiles every seed rule", () => {
    for (const r of ONECARD_BANK_RULES) {
      expect(compileRule(r)).not.toBeNull();
    }
  });
});

describe("OneCard booking or transaction", () => {
  const sender = "AD-ONECRD-S";

  it("parses a booking transaction", () => {
    const { parsed, ruleId } = parse(
      sender,
      "You've made a booking of Rs. 1500.00 on MakeMyTrip on card ending 4321"
    );
    expect(ruleId).toBe(ONECARD_BOOKING_TRANSACTION_RULE.id);
    expect(parsed.amount).toBe(1500);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.merchant).toBe("MAKEMYTRIP");
    expect(parsed.accountLast4).toBe("4321");
    expect(parsed.occurredAt).toBeNull();
  });

  it("parses a transaction with comma-formatted amount", () => {
    const { parsed, ruleId } = parse(
      "VM-ONECARD-S",
      "You've made a transaction of Rs. 9,999 on Flipkart on card 4321"
    );
    expect(ruleId).toBe(ONECARD_BOOKING_TRANSACTION_RULE.id);
    expect(parsed.amount).toBe(9999);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.merchant).toBe("FLIPKART");
    expect(parsed.accountLast4).toBe("4321");
  });
});

describe("OneCard fuel spend", () => {
  const sender = "CP-OneCrd-S";

  it("parses a fuel transaction", () => {
    const { parsed, ruleId } = parse(
      sender,
      "You've fueled up for Rs. 1200 at HPCL Petrol Pump on card ending 4321"
    );
    expect(ruleId).toBe(ONECARD_FUEL_RULE.id);
    expect(parsed.amount).toBe(1200);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.merchant).toBe("HPCL PETROL PUMP");
    expect(parsed.accountLast4).toBe("4321");
  });

  it("parses a fuel transaction with decimal amount", () => {
    const { parsed, ruleId } = parse(
      "ONECRD",
      "You've fueled up for Rs. 500.50 at Indian Oil on card 4321"
    );
    expect(ruleId).toBe(ONECARD_FUEL_RULE.id);
    expect(parsed.amount).toBe(500.5);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.merchant).toBe("INDIAN OIL");
    expect(parsed.accountLast4).toBe("4321");
  });
});

describe("OneCard spent", () => {
  const sender = "ONECARD";

  it("parses spent at merchant with ending format", () => {
    const { parsed, ruleId } = parse(
      sender,
      "You've spent Rs. 80.00 at Starbucks on card ending 4321"
    );
    expect(ruleId).toBe(ONECARD_SPENT_RULE.id);
    expect(parsed.amount).toBe(80);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.merchant).toBe("STARBUCKS");
    expect(parsed.accountLast4).toBe("4321");
  });

  it("parses spent on merchant with raw card format", () => {
    const { parsed, ruleId } = parse(
      sender,
      "You've spent Rs. 499 on Netflix on card 4321"
    );
    expect(ruleId).toBe(ONECARD_SPENT_RULE.id);
    expect(parsed.amount).toBe(499);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.merchant).toBe("NETFLIX");
    expect(parsed.accountLast4).toBe("4321");
  });
});

/// <reference types="jest" />
import { parseMessage } from "@/ingestion/parser";
import { compileRule, type CompiledRule } from "@/ingestion/ruleEngine";
import {
  AIRTEL_BANK_RULES,
  AIRTEL_CREDIT_RULE,
  AIRTEL_DEBIT_V1_RULE,
  AIRTEL_DEBIT_V2_RULE,
} from "@/db/seedAirtelBank";

// Compile the seed rules the same way the app does at runtime.
const rules: CompiledRule[] = AIRTEL_BANK_RULES.flatMap((r) => {
  const c = compileRule(r);
  return c ? [c] : [];
});
const parse = (sender: string, body: string) => parseMessage(sender, body, rules);

describe("Airtel Payments Bank rules compile", () => {
  it("compiles every seed rule", () => {
    for (const r of AIRTEL_BANK_RULES) {
      expect(compileRule(r)).not.toBeNull();
    }
  });
});

describe("Airtel Payments Bank Credit", () => {
  const sender = "AD-AIRBNK-S";

  it("parses a credit with txn ID", () => {
    const { parsed, ruleId } = parse(
      sender,
      "Airtel Payments Bank a/c is credited with Rs.20.00. Txn ID: 560992310006. Call 180023400 for help"
    );
    expect(ruleId).toBe(AIRTEL_CREDIT_RULE.id);
    expect(parsed.amount).toBe(20);
    expect(parsed.type).toBe("CREDIT");
    expect(parsed.merchant).toBe("Airtel Payments Bank Transaction");
    expect(parsed.ref).toBe("560992310006");
  });

  it("parses a credit without txn ID", () => {
    const { parsed, ruleId } = parse(
      sender,
      "Airtel Payments Bank a/c is credited with Rs.150.50. Call 180023400 for help"
    );
    expect(ruleId).toBe(AIRTEL_CREDIT_RULE.id);
    expect(parsed.amount).toBe(150.5);
    expect(parsed.type).toBe("CREDIT");
    expect(parsed.merchant).toBe("Airtel Payments Bank Transaction");
    expect(parsed.ref).toBeNull();
  });
});

describe("Airtel Payments Bank Debit", () => {
  const sender = "XX-AIRBNK-T";

  it("parses a debit (amount leading) with txn ID", () => {
    const { parsed, ruleId } = parse(
      sender,
      "Rs. 5.00 debited from Airtel Payments Bank a/c Txn ID 12345678 Bal:15.56 Call 180023400 for help"
    );
    expect(ruleId).toBe(AIRTEL_DEBIT_V1_RULE.id);
    expect(parsed.amount).toBe(5);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.merchant).toBe("Airtel Payments Bank Transaction");
    expect(parsed.ref).toBe("12345678");
  });

  it("filters out masked txn ID", () => {
    const { parsed, ruleId } = parse(
      sender,
      "Rs. 5.00 debited from Airtel Payments Bank a/c Txn ID xxxxxxxx Bal:15.56 Call 180023400 for help"
    );
    expect(ruleId).toBe(AIRTEL_DEBIT_V1_RULE.id);
    expect(parsed.amount).toBe(5);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.merchant).toBe("Airtel Payments Bank Transaction");
    expect(parsed.ref).toBeNull();
  });

  it("parses a debit (amount trailing) with txn ID", () => {
    const { parsed, ruleId } = parse(
      sender,
      "Airtel Payments Bank a/c debited with Rs.120.00. Txn ID: 987654321. Call 180023400 for help"
    );
    expect(ruleId).toBe(AIRTEL_DEBIT_V2_RULE.id);
    expect(parsed.amount).toBe(120);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.merchant).toBe("Airtel Payments Bank Transaction");
    expect(parsed.ref).toBe("987654321");
  });
});

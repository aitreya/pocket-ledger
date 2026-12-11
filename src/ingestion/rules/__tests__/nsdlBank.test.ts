/// <reference types="jest" />
import { parseMessage } from "@/ingestion/parser";
import { compileRule, type CompiledRule } from "@/ingestion/ruleEngine";
import {
  NSDL_BANK_RULES,
  NSDL_UPI_DEBIT_V1_RULE,
  NSDL_UPI_DEBIT_V2_RULE,
  NSDL_UPI_CREDIT_V1_RULE,
  NSDL_UPI_CREDIT_V2_RULE,
} from "@/db/seedNsdlBank";

// Compile the seed rules the same way the app does at runtime.
const rules: CompiledRule[] = NSDL_BANK_RULES.flatMap((r) => {
  const c = compileRule(r);
  return c ? [c] : [];
});
const parse = (sender: string, body: string) => parseMessage(sender, body, rules);

describe("NSDL Payments Bank rules compile", () => {
  it("compiles every seed rule", () => {
    for (const r of NSDL_BANK_RULES) {
      expect(compileRule(r)).not.toBeNull();
    }
  });
});

describe("NSDL Payments Bank UPI debit", () => {
  const sender = "AD-NSDLPB";

  it("parses a UPI debit v1 (starting with Rs)", () => {
    const { parsed, ruleId } = parse(
      sender,
      "Rs. 100.00 debited from A/c XX1234 for linked myupihandle@oksbi. UPI Ref 122345526539 on 07-07-2026 15:30:22"
    );
    expect(ruleId).toBe(NSDL_UPI_DEBIT_V1_RULE.id);
    expect(parsed.amount).toBe(100);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.accountLast4).toBe("1234");
    expect(parsed.merchant).toBe("MYUPIHANDLE");
    expect(parsed.ref).toBe("122345526539");
    expect(parsed.occurredAt).not.toBeNull();
  });

  it("parses a UPI debit v1 with dotted merchant", () => {
    const { parsed, ruleId } = parse(
      sender,
      "Rs 1,250.50 debited for A/c XX5678 for linked business.name@okaxis. UPI Ref 122345526540"
    );
    expect(ruleId).toBe(NSDL_UPI_DEBIT_V1_RULE.id);
    expect(parsed.amount).toBe(1250.5);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.accountLast4).toBe("5678");
    expect(parsed.merchant).toBe("BUSINESS.NAME");
    expect(parsed.ref).toBe("122345526540");
  });

  it("parses a UPI debit v2 (starting with A/c / customer info)", () => {
    const { parsed, ruleId } = parse(
      sender,
      "Your A/c XX1234 has been debited for Rs 100.00 for linked myupihandle@oksbi. UPI Ref 122345526539 on 07-07-2026 15:30:22"
    );
    expect(ruleId).toBe(NSDL_UPI_DEBIT_V2_RULE.id);
    expect(parsed.amount).toBe(100);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.accountLast4).toBe("1234");
    expect(parsed.merchant).toBe("MYUPIHANDLE");
    expect(parsed.ref).toBe("122345526539");
    expect(parsed.occurredAt).not.toBeNull();
  });
});

describe("NSDL Payments Bank UPI credit", () => {
  const sender = "VM-NSDLPB-S";

  it("parses a UPI credit v1 (starting with Rs)", () => {
    const { parsed, ruleId } = parse(
      sender,
      "Rs.500.00 credited to A/c no XX1234 via UPI. UPI Ref No 512345678914 on 07-07-2026 10:15:00"
    );
    expect(ruleId).toBe(NSDL_UPI_CREDIT_V1_RULE.id);
    expect(parsed.amount).toBe(500);
    expect(parsed.type).toBe("CREDIT");
    expect(parsed.accountLast4).toBe("1234");
    expect(parsed.ref).toBe("512345678914");
    expect(parsed.occurredAt).not.toBeNull();
  });

  it("parses a UPI credit v1 without date/via UPI", () => {
    const { parsed, ruleId } = parse(
      sender,
      "Rs 5,000.00 credited to your A/c XX5678. (UPI Ref No 512345678915)"
    );
    expect(ruleId).toBe(NSDL_UPI_CREDIT_V1_RULE.id);
    expect(parsed.amount).toBe(5000);
    expect(parsed.type).toBe("CREDIT");
    expect(parsed.accountLast4).toBe("5678");
    expect(parsed.ref).toBe("512345678915");
  });

  it("parses a UPI credit v2 (starting with A/c / customer info)", () => {
    const { parsed, ruleId } = parse(
      sender,
      "Your A/c no XX1234 has been credited with Rs 500.00 (UPI Ref No 512345678914) on 07-07-2026 10:15:00"
    );
    expect(ruleId).toBe(NSDL_UPI_CREDIT_V2_RULE.id);
    expect(parsed.amount).toBe(500);
    expect(parsed.type).toBe("CREDIT");
    expect(parsed.accountLast4).toBe("1234");
    expect(parsed.ref).toBe("512345678914");
    expect(parsed.occurredAt).not.toBeNull();
  });
});

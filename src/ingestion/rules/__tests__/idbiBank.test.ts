/// <reference types="jest" />
import { parseMessage } from "@/ingestion/parser";
import { compileRule, type CompiledRule } from "@/ingestion/ruleEngine";
import { IDBI_BANK_RULES } from "@/db/seedidbiBank";

const rules: CompiledRule[] = IDBI_BANK_RULES.flatMap((r) => {
  const c = compileRule(r);
  return c ? [c] : [];
});

const parse = (sender: string, body: string) => parseMessage(sender, body, rules);

describe("IDBI Bank Parser", () => {
  it("parses account debit with (standard)", () => {
    const { parsed, ruleId } = parse(
      "AD-IDBIBK-S",
      "Your IDBI Bank Acct XX1234 has been successfully debited with Rs 59.00 on 07-07-26 towards BANK CHARGES for. Bal Rs 3694.38"
    );
    expect(ruleId).toBe("idbi-debit-with-v1");
    expect(parsed.amount).toBe(59);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.accountLast4).toBe("1234");
    expect(parsed.merchant).toBe("BANK CHARGES");
    expect(parsed.occurredAt).not.toBeNull();
  });

  it("parses account debit with RRN", () => {
    const { parsed, ruleId } = parse(
      "AD-IDBI-S",
      "Acct XX9876 debited with Rs. 1,250.50 on 08-05-2025 towards AMAZON RETAIL for RRN 519766155631"
    );
    expect(ruleId).toBe("idbi-debit-with-v1");
    expect(parsed.amount).toBe(1250.5);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.accountLast4).toBe("9876");
    expect(parsed.merchant).toBe("AMAZON RETAIL");
    expect(parsed.ref).toBe("519766155631");
    expect(parsed.occurredAt).not.toBeNull();
  });

  it("parses UPI debit for", () => {
    const { parsed, ruleId } = parse(
      "VM-IDBIBANK",
      "IDBI Bank Acct XX1234 debited for Rs 1040.00 on 07-07-26 towards merchant@upi for UPI:123456789012"
    );
    expect(ruleId).toBe("idbi-debit-for-v1");
    expect(parsed.amount).toBe(1040);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.accountLast4).toBe("1234");
    expect(parsed.merchant).toBe("MERCHANT@UPI");
    expect(parsed.ref).toBe("123456789012");
    expect(parsed.occurredAt).not.toBeNull();
  });

  it("parses credit with salary format", () => {
    const { parsed, ruleId } = parse(
      "AD-IDBIBK-S",
      "IDBI Bank Acct XX1234 credited with Rs 5000.00 on 07-07-26; SALARY credited. Bal Rs 15000.00"
    );
    expect(ruleId).toBe("idbi-credit-v1");
    expect(parsed.amount).toBe(5000);
    expect(parsed.type).toBe("CREDIT");
    expect(parsed.accountLast4).toBe("1234");
    expect(parsed.merchant).toBe("SALARY");
    expect(parsed.occurredAt).not.toBeNull();
  });

  it("parses credit with towards format", () => {
    const { parsed, ruleId } = parse(
      "AD-IDBIBK-S",
      "Acct XX9876 has been credited with Rs. 10,000.00 on 08-05-2025 towards REFUND for"
    );
    expect(ruleId).toBe("idbi-credit-v1");
    expect(parsed.amount).toBe(10000);
    expect(parsed.type).toBe("CREDIT");
    expect(parsed.accountLast4).toBe("9876");
    expect(parsed.merchant).toBe("REFUND");
    expect(parsed.occurredAt).not.toBeNull();
  });
});

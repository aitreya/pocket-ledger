/// <reference types="jest" />
import { parseMessage } from "@/ingestion/parser";
import { compileRule, type CompiledRule } from "@/ingestion/ruleEngine";
import { KERALA_GRAMIN_BANK_RULES } from "@/db/seedKeralaGraminBank";

const rules: CompiledRule[] = KERALA_GRAMIN_BANK_RULES.flatMap((r) => {
  const c = compileRule(r);
  return c ? [c] : [];
});

const parse = (sender: string, body: string) => parseMessage(sender, body, rules);

describe("Kerala Gramin Bank Parser", () => {
  it("parses a UPI debit message (Shape 1)", () => {
    const body =
      "Your a/c no. XXXX12345 is debited for Rs.160.00 on 28/7/25 05:06 PM and credited to a/c no. XXXXX00019 (UPI Ref no 170632692557)";
    const { parsed, ruleId } = parse("AD-KGBANK-S", body);
    expect(ruleId).toBe("keralagramin-upi-debit-v1");
    expect(parsed.amount).toBe(160);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.merchant).toBe("UPI Transfer");
    expect(parsed.accountLast4).toBe("2345");
    expect(parsed.ref).toBe("170632692557");
    expect(parsed.occurredAt).not.toBeNull();
  });

  it("parses a UPI credit message (Shape 2)", () => {
    const body =
      "Dear Customer, Account XXXX123 is credited with INR 3000 on 20-10-2025 08:15:26 from 7025784485@upi. UPI Ref. no. 529807237409";
    const { parsed, ruleId } = parse("BX-KGBANK-S", body);
    expect(ruleId).toBe("keralagramin-upi-credit-v1");
    expect(parsed.amount).toBe(3000);
    expect(parsed.type).toBe("CREDIT");
    expect(parsed.merchant).toBe("7025784485@UPI");
    expect(parsed.accountLast4).toBe("123");
    expect(parsed.ref).toBe("529807237409");
    expect(parsed.occurredAt).not.toBeNull();
  });

  it("parses a general debit message (Shape 3)", () => {
    const body =
      "Your a/c no. XXXX12345 is debited for Rs.1500.00 on 29-07-2025 14:30:15";
    const { parsed, ruleId } = parse("AD-KGBANK-S", body);
    expect(ruleId).toBe("keralagramin-generic-debit-v1");
    expect(parsed.amount).toBe(1500);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.accountLast4).toBe("2345");
    expect(parsed.occurredAt).not.toBeNull();
  });

  it("parses a general credit message (Shape 4)", () => {
    const body =
      "Dear Customer, Account XXXX123 is credited with INR 5000.50 on 28/7/25 03:45 PM";
    const { parsed, ruleId } = parse("BX-KGBANK-S", body);
    expect(ruleId).toBe("keralagramin-generic-credit-v1");
    expect(parsed.amount).toBe(5000.5);
    expect(parsed.type).toBe("CREDIT");
    expect(parsed.accountLast4).toBe("123");
    expect(parsed.occurredAt).not.toBeNull();
  });
});

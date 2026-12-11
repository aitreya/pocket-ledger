/// <reference types="jest" />
import { parseMessage } from "@/ingestion/parser";
import { compileRule, type CompiledRule } from "@/ingestion/ruleEngine";
import { KERALA_BANK_RULES } from "@/db/seedKeralaBank";

const rules: CompiledRule[] = KERALA_BANK_RULES.flatMap((r) => {
  const c = compileRule(r);
  return c ? [c] : [];
});

const parse = (sender: string, body: string) => parseMessage(sender, body, rules);

describe("Kerala Bank Parser", () => {
  it("parses a credited message with merchant and ref", () => {
    const body =
      "Dear Customer Your A/c no XXXX0024 is credited with 15000.00 on 06-06-2026 by Loan Recovery From : 139451061. Balance is -579822.00 - Kerala Bank";
    const { parsed, ruleId } = parse("VM-KELBNK-S", body);
    expect(ruleId).toBe("kerala-credited-v1");
    expect(parsed.amount).toBe(15000);
    expect(parsed.type).toBe("CREDIT");
    expect(parsed.accountLast4).toBe("0024");
    expect(parsed.merchant).toBe("LOAN RECOVERY");
    expect(parsed.ref).toBe("139451061");
    expect(parsed.occurredAt).not.toBeNull();
  });

  it("parses a credited message without merchant and ref", () => {
    const body =
      "Dear Customer Your A/c no XXXX0024 is credited with 5000.00 on 06-06-2026. Balance is 1000.00 - Kerala Bank";
    const { parsed, ruleId } = parse("VM-KELBNK-S", body);
    expect(ruleId).toBe("kerala-credited-v1");
    expect(parsed.amount).toBe(5000);
    expect(parsed.type).toBe("CREDIT");
    expect(parsed.accountLast4).toBe("0024");
    expect(parsed.merchant).toBeNull();
    expect(parsed.ref).toBeNull();
    expect(parsed.occurredAt).not.toBeNull();
  });

  it("parses a debited message with merchant and ref", () => {
    const body =
      "Dear Customer Your A/c no XXXX0024 is debited with 2500.50 on 07-06-2026 by Electricity Board From : 987654321. Balance is 45000.00 - Kerala Bank";
    const { parsed, ruleId } = parse("VM-KELBNK-S", body);
    expect(ruleId).toBe("kerala-debited-v1");
    expect(parsed.amount).toBe(2500.5);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.accountLast4).toBe("0024");
    expect(parsed.merchant).toBe("ELECTRICITY BOARD");
    expect(parsed.ref).toBe("987654321");
    expect(parsed.occurredAt).not.toBeNull();
  });

  it("parses a debited message without merchant and ref", () => {
    const body =
      "Dear Customer Your A/c no XXXX0024 is debited with 100.00 on 07-06-2026 - Kerala Bank";
    const { parsed, ruleId } = parse("VM-KELBNK-S", body);
    expect(ruleId).toBe("kerala-debited-v1");
    expect(parsed.amount).toBe(100);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.accountLast4).toBe("0024");
    expect(parsed.merchant).toBeNull();
    expect(parsed.ref).toBeNull();
    expect(parsed.occurredAt).not.toBeNull();
  });
});

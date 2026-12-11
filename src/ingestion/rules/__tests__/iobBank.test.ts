/// <reference types="jest" />
import { parseMessage } from "@/ingestion/parser";
import { compileRule, type CompiledRule } from "@/ingestion/ruleEngine";
import { IOB_BANK_RULES } from "@/db/seedIobBank";

const rules: CompiledRule[] = IOB_BANK_RULES.flatMap((r) => {
  const c = compileRule(r);
  return c ? [c] : [];
});

const parse = (sender: string, body: string) => parseMessage(sender, body, rules);

describe("Indian Overseas Bank (IOB)", () => {
  it("parses a UPI credit transaction (credited by)", () => {
    const body =
      "Your a/c no. XXXXX92 is credited by Rs.906.00 on 2025-08-28 17:15:30, from SIDDHANT SIN-7737219900@su(UPI Ref no 560699645381).Payer Remark - Paid via Supe -IOB";
    const { parsed, ruleId } = parse("VM-IOBCHN-S", body);

    expect(ruleId).toBe("iob-upi-credited-by-v1");
    expect(parsed.amount).toBe(906);
    expect(parsed.type).toBe("CREDIT");
    expect(parsed.merchant).toBe("SIDDHANT SIN");
    expect(parsed.accountLast4).toBe("92");
    expect(parsed.ref).toBe("560699645381");
    expect(parsed.occurredAt).not.toBeNull();
  });

  it("parses a credit transaction (credited with)", () => {
    const body =
      "Your a/c no. XXXXX92 credited with Rs.500.00 on 2025-08-28 17:15:30 from JOHN DOE-johndoe@okaxis(UPI Ref no 123456789012).";
    const { parsed, ruleId } = parse("AD-IOB-S", body);

    expect(ruleId).toBe("iob-upi-credited-with-v1");
    expect(parsed.amount).toBe(500);
    expect(parsed.type).toBe("CREDIT");
    expect(parsed.merchant).toBe("JOHN DOE");
    expect(parsed.accountLast4).toBe("92");
    expect(parsed.ref).toBe("123456789012");
  });

  it("parses a UPI debit transaction (debited by)", () => {
    const body =
      "Your a/c no. XXXXX92 is debited by Rs.906.00 on 2025-08-28 17:15:30, to SIDDHANT SIN-7737219900@su(UPI Ref no 560699645381).";
    const { parsed, ruleId } = parse("VM-IOBCHN-S", body);

    expect(ruleId).toBe("iob-upi-debited-by-v1");
    expect(parsed.amount).toBe(906);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.merchant).toBe("SIDDHANT SIN");
    expect(parsed.accountLast4).toBe("92");
    expect(parsed.ref).toBe("560699645381");
  });

  it("parses a merchant debit transaction (debited for)", () => {
    const body =
      "Your a/c no. XXXXX92 debited for Rs.100.50 on 2025-08-28 17:15:30 to ZOMATO.";
    const { parsed, ruleId } = parse("AD-IOB-S", body);

    expect(ruleId).toBe("iob-debited-for-v1");
    expect(parsed.amount).toBe(100.5);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.merchant).toBe("ZOMATO");
    expect(parsed.accountLast4).toBe("92");
    expect(parsed.ref).toBeNull();
  });
});

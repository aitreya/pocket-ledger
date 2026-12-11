/// <reference types="jest" />
import { compileRule, runCompiledRule, type CompiledRule } from "@/ingestion/ruleEngine";
import {
  UCO_DEBIT_RULE,
  UCO_UPI_DEBIT_RULE,
  UCO_CREDIT_RULE,
  UCO_UPI_CREDIT_RULE,
} from "@/db/seedUcoBank";

const sender = "AD-UCOBNK-S";

function compile(rule: typeof UCO_DEBIT_RULE): CompiledRule {
  const c = compileRule(rule);
  if (!c) throw new Error(`failed to compile ${rule.id}`);
  return c;
}

describe("UCO Bank UPI debit", () => {
  const rule = compile(UCO_UPI_DEBIT_RULE);

  it("parses a UPI debit message", () => {
    const body =
      "A/c XX1111 Debited with Rs.2000.00 on 21-09-2025 by UCO-UPI.Avl Bal Rs.11111.11. Report Dispute https://spgrs.ucoonline.in/Home_Page.jsp";
    const parsed = runCompiledRule(rule, sender, body);
    expect(parsed).not.toBeNull();
    expect(parsed?.amount).toBe(2000);
    expect(parsed?.type).toBe("DEBIT");
    expect(parsed?.merchant).toBe("UPI Transfer");
    expect(parsed?.accountLast4).toBe("1111");
    expect(parsed?.occurredAt).not.toBeNull();
  });
});

describe("UCO Bank debit", () => {
  const rule = compile(UCO_DEBIT_RULE);

  it("parses a non-UPI debit message with a specific merchant", () => {
    const body =
      "A/c XX9999 Debited with Rs.450.50 on 10-12-2026 by AMAZON.Avl Bal Rs.5432.10. Report Dispute https://spgrs.ucoonline.in/Home_Page.jsp";
    const parsed = runCompiledRule(rule, sender, body);
    expect(parsed).not.toBeNull();
    expect(parsed?.amount).toBe(450.5);
    expect(parsed?.type).toBe("DEBIT");
    expect(parsed?.merchant).toBe("AMAZON");
    expect(parsed?.accountLast4).toBe("9999");
    expect(parsed?.occurredAt).not.toBeNull();
  });

  it("parses a debit message with a comma in the amount", () => {
    const body =
      "A/c XX1234 Debited with Rs.12,500.00 on 05-07-2026 by SWIGGY.Avl Bal Rs.800.00. Report Dispute https://spgrs.ucoonline.in/Home_Page.jsp";
    const parsed = runCompiledRule(rule, sender, body);
    expect(parsed).not.toBeNull();
    expect(parsed?.amount).toBe(12500);
    expect(parsed?.type).toBe("DEBIT");
    expect(parsed?.merchant).toBe("SWIGGY");
    expect(parsed?.accountLast4).toBe("1234");
  });
});

describe("UCO Bank UPI credit", () => {
  const rule = compile(UCO_UPI_CREDIT_RULE);

  it("parses a UPI credit message", () => {
    const body =
      "A/c XX1111 Credited with Rs.2,000.00 on 21-09-2025 by UCO-UPI.Avl Bal Rs.11111.11. Report Dispute https://spgrs.ucoonline.in/Home_Page.jsp -UCO Bank";
    const parsed = runCompiledRule(rule, sender, body);
    expect(parsed).not.toBeNull();
    expect(parsed?.amount).toBe(2000);
    expect(parsed?.type).toBe("CREDIT");
    expect(parsed?.merchant).toBe("UPI Transfer");
    expect(parsed?.accountLast4).toBe("1111");
    expect(parsed?.occurredAt).not.toBeNull();
  });
});

describe("UCO Bank credit", () => {
  const rule = compile(UCO_CREDIT_RULE);

  it("parses a credit message with a specific merchant", () => {
    const body =
      "A/c XX8888 Credited with Rs.150.00 on 01-01-2026 by PAYTM.Avl Bal Rs.1250.00. Report Dispute https://spgrs.ucoonline.in/Home_Page.jsp -UCO Bank";
    const parsed = runCompiledRule(rule, sender, body);
    expect(parsed).not.toBeNull();
    expect(parsed?.amount).toBe(150);
    expect(parsed?.type).toBe("CREDIT");
    expect(parsed?.merchant).toBe("PAYTM");
    expect(parsed?.accountLast4).toBe("8888");
    expect(parsed?.occurredAt).not.toBeNull();
  });
});

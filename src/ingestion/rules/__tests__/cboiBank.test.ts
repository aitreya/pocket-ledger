/// <reference types="jest" />
import { compileRule, runCompiledRule, type CompiledRule } from "@/ingestion/ruleEngine";
import {
  CBOI_UPI_DEBIT_RULE,
  CBOI_UPI_CREDIT_RULE,
  CBOI_TRANSFER_CREDIT_RULE,
  CBOI_DEBIT_AMOUNT_LEADING_RULE,
  CBOI_CREDIT_AMOUNT_LEADING_RULE,
} from "@/db/seedcboiBank";

const sender = "AA-CENTBK-S";

function compile(rule: typeof CBOI_UPI_DEBIT_RULE): CompiledRule {
  const c = compileRule(rule);
  if (!c) throw new Error(`failed to compile ${rule.id}`);
  return c;
}

describe("Central Bank of India UPI debit", () => {
  const rule = compile(CBOI_UPI_DEBIT_RULE);

  it("parses a UPI debit message with a specific merchant", () => {
    const body =
      "A/c xxxxxx1234 debited by Rs.1,500.00 on 07-07-26 to merchant@ybl via UPI. Ref No. 627192837192. Clear Bal Rs.25,000.50 CR -CBoI";
    const parsed = runCompiledRule(rule, sender, body);
    expect(parsed).not.toBeNull();
    expect(parsed?.amount).toBe(1500);
    expect(parsed?.type).toBe("DEBIT");
    expect(parsed?.merchant).toBe("MERCHANT@YBL");
    expect(parsed?.accountLast4).toBe("1234");
    expect(parsed?.ref).toBe("627192837192");
    expect(parsed?.occurredAt).not.toBeNull();
  });

  it("parses an account debit with no explicit merchant (falls back to merchantConst)", () => {
    const body =
      "account XX9876 debited by Rs.250 on 12-10-2026 via UPI. Ref No 987654321012. Total Bal Rs.4200.00 CR -CBoI";
    const parsed = runCompiledRule(rule, sender, body);
    expect(parsed).not.toBeNull();
    expect(parsed?.amount).toBe(250);
    expect(parsed?.type).toBe("DEBIT");
    expect(parsed?.merchant).toBe("UPI Payment"); // Exact case as defined in merchantConst
    expect(parsed?.accountLast4).toBe("9876");
    expect(parsed?.ref).toBe("987654321012");
  });
});

describe("Central Bank of India UPI credit", () => {
  const rule = compile(CBOI_UPI_CREDIT_RULE);

  it("parses a UPI credit message with a specific sender VPA", () => {
    const body =
      "A/c xxxxxx1234 credited by Rs.5,000.00 on 07-07-26 from sender@ybl via UPI. Ref No 627192837192. Clear Bal Rs.35,000.00 CR -CBoI";
    const parsed = runCompiledRule(rule, sender, body);
    expect(parsed).not.toBeNull();
    expect(parsed?.amount).toBe(5000);
    expect(parsed?.type).toBe("CREDIT");
    expect(parsed?.merchant).toBe("SENDER@YBL");
    expect(parsed?.accountLast4).toBe("1234");
    expect(parsed?.ref).toBe("627192837192");
    expect(parsed?.occurredAt).not.toBeNull();
  });

  it("parses a UPI credit with self as sender", () => {
    const body =
      "A/c xxxxxx1234 credited by Rs.10,000.00 on 07-07-26 from self. Ref No 627192837192. Clear Bal Rs.45,000.00 CR -CBoI";
    const parsed = runCompiledRule(rule, sender, body);
    expect(parsed).not.toBeNull();
    expect(parsed?.amount).toBe(10000);
    expect(parsed?.type).toBe("CREDIT");
    expect(parsed?.merchant).toBe("SELF");
    expect(parsed?.accountLast4).toBe("1234");
    expect(parsed?.ref).toBe("627192837192");
  });
});

describe("Central Bank of India transfer credit (By.NAME)", () => {
  const rule = compile(CBOI_TRANSFER_CREDIT_RULE);

  it("parses credit with By.NAME (case 1)", () => {
    const body =
      "A/c xxxxxx1234 credited by Rs.10,000.00 on 07-07-26 By.JOHN DOE-CBoI";
    const parsed = runCompiledRule(rule, sender, body);
    expect(parsed).not.toBeNull();
    expect(parsed?.amount).toBe(10000);
    expect(parsed?.type).toBe("CREDIT");
    expect(parsed?.merchant).toBe("JOHN DOE");
    expect(parsed?.accountLast4).toBe("1234");
    expect(parsed?.occurredAt).not.toBeNull();
  });

  it("parses credit with By.NAME (case 2)", () => {
    const body =
      "A/C ending *5678 credited by Rs.2,500.50 on 24-05-2026 By.ABC SERVICES-CENTBK";
    const parsed = runCompiledRule(rule, sender, body);
    expect(parsed).not.toBeNull();
    expect(parsed?.amount).toBe(2500.5);
    expect(parsed?.type).toBe("CREDIT");
    expect(parsed?.merchant).toBe("ABC SERVICES");
    expect(parsed?.accountLast4).toBe("5678");
  });
});

describe("Central Bank of India debit (amount leading)", () => {
  const rule = compile(CBOI_DEBIT_AMOUNT_LEADING_RULE);

  it("parses a debit message where amount leads", () => {
    const body =
      "Rs.500.00 debited from A/c xxxxxx1234 on 07-07-26 to merchant@ybl. Ref No. 627192837192. Clear Bal Rs.4200.00 CR -CBoI";
    const parsed = runCompiledRule(rule, sender, body);
    expect(parsed).not.toBeNull();
    expect(parsed?.amount).toBe(500);
    expect(parsed?.type).toBe("DEBIT");
    expect(parsed?.merchant).toBe("MERCHANT@YBL");
    expect(parsed?.accountLast4).toBe("1234");
    expect(parsed?.ref).toBe("627192837192");
    expect(parsed?.occurredAt).not.toBeNull();
  });
});

describe("Central Bank of India credit (amount leading)", () => {
  const rule = compile(CBOI_CREDIT_AMOUNT_LEADING_RULE);

  it("parses a credit message where amount leads", () => {
    const body =
      "Rs.5,000.00 credited to A/c xxxxxx1234 on 07-07-26 from sender@ybl. Ref No 627192837192. Total Bal Rs.35,000.00 CR -CBoI";
    const parsed = runCompiledRule(rule, sender, body);
    expect(parsed).not.toBeNull();
    expect(parsed?.amount).toBe(5000);
    expect(parsed?.type).toBe("CREDIT");
    expect(parsed?.merchant).toBe("SENDER@YBL");
    expect(parsed?.accountLast4).toBe("1234");
    expect(parsed?.ref).toBe("627192837192");
    expect(parsed?.occurredAt).not.toBeNull();
  });
});

/// <reference types="jest" />
import { compileRule, runCompiledRule, type CompiledRule } from "@/ingestion/ruleEngine";
import {
  CITY_UNION_UPI_DEBIT_RULE,
  CITY_UNION_UPI_CREDIT_RULE,
  CITY_UNION_ACCOUNT_DEBIT_RULE,
  CITY_UNION_ACCOUNT_CREDIT_RULE,
  CITY_UNION_NEFT_CREDIT_RULE,
} from "@/db/seedcityUnionBank";

const sender = "AA-CUBLTD-S";

function compile(rule: typeof CITY_UNION_UPI_DEBIT_RULE): CompiledRule {
  const c = compileRule(rule);
  if (!c) throw new Error(`failed to compile ${rule.id}`);
  return c;
}

describe("City Union Bank UPI debit", () => {
  const rule = compile(CITY_UNION_UPI_DEBIT_RULE);

  it("parses a UPI debit message", () => {
    const body =
      "Your a/c no. XXXXXXXXXXXXXXX1234 is debited for Rs.111.00 on 01-09-2025 and credited to a/c no. YYYYYYYYYYYYYYY (UPI Ref no 123456789012)";
    const parsed = runCompiledRule(rule, sender, body);
    expect(parsed).not.toBeNull();
    expect(parsed?.amount).toBe(111);
    expect(parsed?.type).toBe("DEBIT");
    expect(parsed?.merchant).toBe("UPI Transfer");
    expect(parsed?.accountLast4).toBe("1234");
    expect(parsed?.ref).toBe("123456789012");
    expect(parsed?.occurredAt).not.toBeNull();
  });
});

describe("City Union Bank UPI credit", () => {
  const rule = compile(CITY_UNION_UPI_CREDIT_RULE);

  it("parses a UPI credit message", () => {
    const body =
      "Your a/c no. XXXXXXXXXXXXXXX1234 is credited for Rs.111.00 on 01-09-2025 and debited from a/c no. YYYYYYYYYYYYYYY (UPI Ref no 123456789012)";
    const parsed = runCompiledRule(rule, sender, body);
    expect(parsed).not.toBeNull();
    expect(parsed?.amount).toBe(111);
    expect(parsed?.type).toBe("CREDIT");
    expect(parsed?.merchant).toBe("UPI Transfer");
    expect(parsed?.accountLast4).toBe("1234");
    expect(parsed?.ref).toBe("123456789012");
    expect(parsed?.occurredAt).not.toBeNull();
  });
});

describe("City Union Bank account debit", () => {
  const rule = compile(CITY_UNION_ACCOUNT_DEBIT_RULE);

  it("parses an account debit message", () => {
    const body =
      "Your a/c no. XXXXXXXXXXXXXXX5678 is debited for Rs.250.00 on 02-09-2025 and credited to a/c no. ZZZZZZZZZZZZZZZ";
    const parsed = runCompiledRule(rule, sender, body);
    expect(parsed).not.toBeNull();
    expect(parsed?.amount).toBe(250);
    expect(parsed?.type).toBe("DEBIT");
    expect(parsed?.merchant).toBe("Account Transfer");
    expect(parsed?.accountLast4).toBe("5678");
    expect(parsed?.ref).toBeNull();
    expect(parsed?.occurredAt).not.toBeNull();
  });
});

describe("City Union Bank account credit", () => {
  const rule = compile(CITY_UNION_ACCOUNT_CREDIT_RULE);

  it("parses an account credit message", () => {
    const body =
      "Your a/c no. XXXXXXXXXXXXXXX5678 is credited for Rs.500.50 on 02-09-2025 and debited from a/c no. ZZZZZZZZZZZZZZZ";
    const parsed = runCompiledRule(rule, sender, body);
    expect(parsed).not.toBeNull();
    expect(parsed?.amount).toBe(500.5);
    expect(parsed?.type).toBe("CREDIT");
    expect(parsed?.merchant).toBe("Account Transfer");
    expect(parsed?.accountLast4).toBe("5678");
    expect(parsed?.ref).toBeNull();
    expect(parsed?.occurredAt).not.toBeNull();
  });
});

describe("City Union Bank NEFT credit", () => {
  const rule = compile(CITY_UNION_NEFT_CREDIT_RULE);

  it("parses a NEFT credit message with balance", () => {
    const body =
      "Savings No XXXXXXXXXXXXXXX9012 credited with INR 1000.00 towards BY NEFT TRF:AMBANI YYYYYYYYYYYYYYY: on 01-SEP-2025. Avl Bal 120.00";
    const parsed = runCompiledRule(rule, sender, body);
    expect(parsed).not.toBeNull();
    expect(parsed?.amount).toBe(1000);
    expect(parsed?.type).toBe("CREDIT");
    expect(parsed?.merchant).toBe("AMBANI YYYYYYYYYYYYYYY");
    expect(parsed?.merchantNorm).toBe("AMBANI");
    expect(parsed?.accountLast4).toBe("9012");
    expect(parsed?.occurredAt).not.toBeNull();
  });

  it("parses a NEFT credit message without balance", () => {
    const body =
      "Savings No XXXXXXXXXXXXXXX9012 credited with INR 500 towards BY NEFT TRF:AMBANI YYYYYYYYYYYYYYY: on 01-SEP-2025";
    const parsed = runCompiledRule(rule, sender, body);
    expect(parsed).not.toBeNull();
    expect(parsed?.amount).toBe(500);
    expect(parsed?.type).toBe("CREDIT");
    expect(parsed?.merchant).toBe("AMBANI YYYYYYYYYYYYYYY");
    expect(parsed?.merchantNorm).toBe("AMBANI");
    expect(parsed?.accountLast4).toBe("9012");
    expect(parsed?.occurredAt).not.toBeNull();
  });
});

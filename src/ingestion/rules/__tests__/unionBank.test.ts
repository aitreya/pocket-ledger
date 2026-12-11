/// <reference types="jest" />
import { compileRule, runCompiledRule, type CompiledRule } from "@/ingestion/ruleEngine";
import {
  UNION_UPI_DEBIT_RULE,
  UNION_UPI_CREDIT_RULE,
  UNION_UPI_VPA_DEBIT_RULE,
  UNION_UPI_VPA_CREDIT_RULE,
  UNION_MOB_DEBIT_RULE,
  UNION_MOB_CREDIT_RULE,
  UNION_ATM_WITHDRAWAL_RULE,
  UNION_GENERIC_DEBIT_RULE,
  UNION_GENERIC_CREDIT_RULE,
} from "@/db/seedUnionBank";

const sender = "XX-UNIONB-T";

function compile(rule: any): CompiledRule {
  const c = compileRule(rule);
  if (!c) throw new Error(`failed to compile ${rule.id}`);
  return c;
}

describe("Union Bank UPI debit", () => {
  const rule = compile(UNION_UPI_DEBIT_RULE);

  it("parses UPI debit with slash and ref", () => {
    const body =
      "A/c *1234 Debited for Rs:100.00 on 11-08-2025 18:28:02 by UPI/Zomato/ref no 123456789000 Avl Bal Rs:12345.67";
    const parsed = runCompiledRule(rule, sender, body);
    expect(parsed).not.toBeNull();
    expect(parsed?.amount).toBe(100);
    expect(parsed?.type).toBe("DEBIT");
    expect(parsed?.merchant).toBe("ZOMATO");
    expect(parsed?.accountLast4).toBe("1234");
    expect(parsed?.ref).toBe("123456789000");
    expect(parsed?.occurredAt).not.toBeNull();
  });

  it("parses UPI debit with spaces and slash in merchant", () => {
    const body =
      "A/c *1234 Debited for Rs:150.50 on 11-08-2025 18:28:02 by UPI/Amazon Pay/ref no 123456789001 Avl Bal Rs:12345.67";
    const parsed = runCompiledRule(rule, sender, body);
    expect(parsed).not.toBeNull();
    expect(parsed?.amount).toBe(150.5);
    expect(parsed?.type).toBe("DEBIT");
    expect(parsed?.merchant).toBe("AMAZON PAY");
    expect(parsed?.accountLast4).toBe("1234");
    expect(parsed?.ref).toBe("123456789001");
  });
});

describe("Union Bank UPI credit", () => {
  const rule = compile(UNION_UPI_CREDIT_RULE);

  it("parses UPI credit", () => {
    const body =
      "A/c *1234 Credited for Rs:500.00 on 11-08-2025 18:28:02 by UPI/Amazon Pay/ref no 123456789001 Avl Bal Rs:12845.67";
    const parsed = runCompiledRule(rule, sender, body);
    expect(parsed).not.toBeNull();
    expect(parsed?.amount).toBe(500);
    expect(parsed?.type).toBe("CREDIT");
    expect(parsed?.merchant).toBe("AMAZON PAY");
    expect(parsed?.accountLast4).toBe("1234");
    expect(parsed?.ref).toBe("123456789001");
  });
});

describe("Union Bank UPI VPA debit", () => {
  const rule = compile(UNION_UPI_VPA_DEBIT_RULE);

  it("parses VPA debit", () => {
    const body =
      "A/c *5678 Debited for Rs.250.00 on 13-08-2025 21:30:15 by VPA swiggy@okaxis ref no 987654321012 Avl Bal Rs:5000.00";
    const parsed = runCompiledRule(rule, sender, body);
    expect(parsed).not.toBeNull();
    expect(parsed?.amount).toBe(250);
    expect(parsed?.type).toBe("DEBIT");
    expect(parsed?.merchant).toBe("SWIGGY");
    expect(parsed?.accountLast4).toBe("5678");
    expect(parsed?.ref).toBe("987654321012");
  });
});

describe("Union Bank UPI VPA credit", () => {
  const rule = compile(UNION_UPI_VPA_CREDIT_RULE);

  it("parses VPA credit", () => {
    const body =
      "A/c *5678 Credited for Rs.1,000.00 on 13-08-2025 22:45:00 transfer from VPA john.doe@okhdfc ref no 987654321013 Avl Bal Rs:6000.00";
    const parsed = runCompiledRule(rule, sender, body);
    expect(parsed).not.toBeNull();
    expect(parsed?.amount).toBe(1000);
    expect(parsed?.type).toBe("CREDIT");
    expect(parsed?.merchant).toBe("JOHN.DOE");
    expect(parsed?.accountLast4).toBe("5678");
    expect(parsed?.ref).toBe("987654321013");
  });
});

describe("Union Bank Mobile Banking debit/credit", () => {
  const debitRule = compile(UNION_MOB_DEBIT_RULE);
  const creditRule = compile(UNION_MOB_CREDIT_RULE);

  it("parses Mob Bk debit", () => {
    const body =
      "A/c *1234 Debited for Rs:100.00 on 11-08-2025 18:28:02 by Mob Bk ref no 123456789000 Avl Bal Rs:12345.67";
    const parsed = runCompiledRule(debitRule, sender, body);
    expect(parsed).not.toBeNull();
    expect(parsed?.amount).toBe(100);
    expect(parsed?.type).toBe("DEBIT");
    expect(parsed?.merchant).toBe("Mobile Banking Transfer");
    expect(parsed?.accountLast4).toBe("1234");
    expect(parsed?.ref).toBe("123456789000");
  });

  it("parses Mob Bk credit", () => {
    const body =
      "A/c *1234 Credited for Rs:2,500.00 on 11-08-2025 18:28:02 by Mob Bk ref no 123456789002 Avl Bal Rs:14845.67";
    const parsed = runCompiledRule(creditRule, sender, body);
    expect(parsed).not.toBeNull();
    expect(parsed?.amount).toBe(2500);
    expect(parsed?.type).toBe("CREDIT");
    expect(parsed?.merchant).toBe("Mobile Banking Transfer");
    expect(parsed?.accountLast4).toBe("1234");
    expect(parsed?.ref).toBe("123456789002");
  });
});

describe("Union Bank ATM withdrawal", () => {
  const rule = compile(UNION_ATM_WITHDRAWAL_RULE);

  it("parses ATM withdrawal with location", () => {
    const body =
      "A/c *1234 Debited for Rs.5000.00 on 11-08-2025 18:28:02 through ATM at DEL-MKT ref no 123456789000 Avl Bal Rs:12345.67";
    const parsed = runCompiledRule(rule, sender, body);
    expect(parsed).not.toBeNull();
    expect(parsed?.amount).toBe(5000);
    expect(parsed?.type).toBe("DEBIT");
    expect(parsed?.merchant).toBe("DEL-MKT");
    expect(parsed?.accountLast4).toBe("1234");
    expect(parsed?.ref).toBe("123456789000");
  });

  it("parses ATM withdrawal without location", () => {
    const body =
      "A/c *1234 Debited for Rs.5000.00 on 11-08-2025 18:28:02 through ATM ref no 123456789000 Avl Bal Rs:12345.67";
    const parsed = runCompiledRule(rule, sender, body);
    expect(parsed).not.toBeNull();
    expect(parsed?.amount).toBe(5000);
    expect(parsed?.type).toBe("DEBIT");
    expect(parsed?.merchant).toBe("ATM Withdrawal");
    expect(parsed?.accountLast4).toBe("1234");
    expect(parsed?.ref).toBe("123456789000");
  });
});

describe("Union Bank generic debit/credit", () => {
  const debitRule = compile(UNION_GENERIC_DEBIT_RULE);
  const creditRule = compile(UNION_GENERIC_CREDIT_RULE);

  it("parses generic debit with to", () => {
    const body =
      "A/c *1234 Debited for Rs.250.00 on 11-08-2025 18:28:02 to Zomato ref no 123456789000 Avl Bal Rs:12345.67";
    const parsed = runCompiledRule(debitRule, sender, body);
    expect(parsed).not.toBeNull();
    expect(parsed?.amount).toBe(250);
    expect(parsed?.type).toBe("DEBIT");
    expect(parsed?.merchant).toBe("ZOMATO");
    expect(parsed?.accountLast4).toBe("1234");
    expect(parsed?.ref).toBe("123456789000");
  });

  it("parses generic credit with from", () => {
    const body =
      "A/c *1234 Credited for Rs.250.00 on 11-08-2025 18:28:02 from Zomato ref no 123456789000 Avl Bal Rs:12345.67";
    const parsed = runCompiledRule(creditRule, sender, body);
    expect(parsed).not.toBeNull();
    expect(parsed?.amount).toBe(250);
    expect(parsed?.type).toBe("CREDIT");
    expect(parsed?.merchant).toBe("ZOMATO");
    expect(parsed?.accountLast4).toBe("1234");
    expect(parsed?.ref).toBe("123456789000");
  });
});

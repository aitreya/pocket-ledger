/// <reference types="jest" />
import { parseMessage } from "@/ingestion/parser";
import { compileRule, type CompiledRule } from "@/ingestion/ruleEngine";
import { BOB_BANK_RULES } from "@/db/seedBobBank";

// Compile the BoB seed rules the same way the app does at runtime.
const rules: CompiledRule[] = BOB_BANK_RULES.flatMap((r) => {
  const c = compileRule(r);
  return c ? [c] : [];
});
const parse = (sender: string, body: string) => parseMessage(sender, body, rules);

const sender = "AD-BOBSMS-S";

describe("Bank of Baroda", () => {
  it("parses a UPI/fund debit (Dr. from / Cr. to VPA)", () => {
    const { parsed, ruleId } = parse(
      sender,
      "Dear Customer, Rs.500.00 Dr. from A/c XXXXXX1234 and Cr. to johnpay@ybl Ref:521123456789. Avl Bal Rs.5,000.00-Bank of Baroda"
    );
    expect(ruleId).toBe("bob-upi-debit-v1");
    expect(parsed.amount).toBe(500);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.merchant).toBe("JOHNPAY");
    expect(parsed.accountLast4).toBe("1234");
    expect(parsed.ref).toBe("521123456789");
  });

  it("parses a second UPI/fund debit with a different amount and VPA", () => {
    const { parsed, ruleId } = parse(
      sender,
      "Dear Customer, Rs.1,250.50 Dr. from A/c XXXXXX9081 and Cr. to swiggyfood@icici Ref:521987654321. Avl Bal Rs.8,749.50-Bank of Baroda"
    );
    expect(ruleId).toBe("bob-upi-debit-v1");
    expect(parsed.amount).toBe(1250.5);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.merchant).toBe("SWIGGYFOOD");
    expect(parsed.accountLast4).toBe("9081");
    expect(parsed.ref).toBe("521987654321");
  });

  it("parses a UPI/account credit", () => {
    const { parsed, ruleId } = parse(
      sender,
      "Dear Customer, Rs.1,000.00 Credited to your A/c XXXXXX1234 towards UPI Ref No 510123456789. Avl Bal Rs.6,000.00-Bank of Baroda"
    );
    expect(ruleId).toBe("bob-upi-credit-v1");
    expect(parsed.amount).toBe(1000);
    expect(parsed.type).toBe("CREDIT");
    expect(parsed.merchant).toBe("UPI CREDIT");
    expect(parsed.accountLast4).toBe("1234");
    expect(parsed.ref).toBe("510123456789");
  });

  it("parses a BOBCARD credit-card spend", () => {
    const { parsed, ruleId } = parse(
      sender,
      "ALERT: INR 1,500.00 is spent on your BOBCARD ending 4321 at AMAZON on 05-Jul-26. Avl Lmt: INR 45,000.00 SMS BLOCK 4321 to 9223440000 if not you-BOB"
    );
    expect(ruleId).toBe("bob-card-spend-v1");
    expect(parsed.amount).toBe(1500);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.merchant).toBe("AMAZON");
    expect(parsed.accountLast4).toBe("4321");
  });

  it("parses a named-payee transfer (no VPA)", () => {
    const { parsed, ruleId } = parse(
      sender,
      "Rs.2,000.00 transferred from A/c XXXXXX1234 to:John Doe. Total Bal:Rs.10,000.00-Bank of Baroda"
    );
    expect(ruleId).toBe("bob-transfer-debit-v1");
    expect(parsed.amount).toBe(2000);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.merchant).toBe("JOHN DOE");
    expect(parsed.accountLast4).toBe("1234");
  });

  it("parses a cash deposit", () => {
    const { parsed, ruleId } = parse(
      sender,
      "Rs.5,000.00 deposited in cash in A/c XXXXXX1234. Avl Bal Rs.15,000.00-Bank of Baroda"
    );
    expect(ruleId).toBe("bob-cash-deposit-v1");
    expect(parsed.amount).toBe(5000);
    expect(parsed.type).toBe("CREDIT");
    expect(parsed.merchant).toBe("CASH DEPOSIT");
    expect(parsed.accountLast4).toBe("1234");
  });

  it("matches a BARODA-only sender header via the second glob alternative", () => {
    const { parsed, ruleId } = parse(
      "AD-BARODA-S",
      "Dear Customer, Rs.750.00 Dr. from A/c XXXXXX5566 and Cr. to shopmart@paytm Ref:521555666777. Avl Bal Rs.2,000.00-Bank of Baroda"
    );
    expect(ruleId).toBe("bob-upi-debit-v1");
    expect(parsed.amount).toBe(750);
    expect(parsed.accountLast4).toBe("5566");
  });

  it("parses an IMPS credit with payee", () => {
    const { parsed, ruleId } = parse(
      sender,
      "Dear Customer, Rs.5,000.00 Credited to your A/c XXXXXX1234 towards IMPS/518212345678 by John Doe. Avl Bal Rs.15,000.00-Bank of Baroda"
    );
    expect(ruleId).toBe("bob-imps-credit-payee-v1");
    expect(parsed.amount).toBe(5000);
    expect(parsed.type).toBe("CREDIT");
    expect(parsed.merchant).toBe("JOHN DOE");
    expect(parsed.accountLast4).toBe("1234");
    expect(parsed.ref).toBe("518212345678");
  });

  it("parses an IMPS credit generic", () => {
    const { parsed, ruleId } = parse(
      sender,
      "Dear Customer, Rs.5,000.00 Credited to your A/c XXXXXX1234 towards IMPS/518212345678. Avl Bal Rs.15,000.00-Bank of Baroda"
    );
    expect(ruleId).toBe("bob-imps-credit-v1");
    expect(parsed.amount).toBe(5000);
    expect(parsed.type).toBe("CREDIT");
    expect(parsed.merchant).toBe("IMPS TRANSFER");
    expect(parsed.accountLast4).toBe("1234");
    expect(parsed.ref).toBe("518212345678");
  });

  it("parses an IMPS debit", () => {
    const { parsed, ruleId } = parse(
      sender,
      "Dear Customer, Rs.3,500.00 Dr. from A/c XXXXXX1234 towards IMPS/518212345679. Avl Bal Rs.11,500.00-Bank of Baroda"
    );
    expect(ruleId).toBe("bob-imps-debit-v1");
    expect(parsed.amount).toBe(3500);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.merchant).toBe("IMPS TRANSFER");
    expect(parsed.accountLast4).toBe("1234");
    expect(parsed.ref).toBe("518212345679");
  });

  it("parses a UPI credit using 'credited with INR' phrasing", () => {
    const { parsed, ruleId } = parse(
      sender,
      "Dear Customer, your A/c XXXXXX1234 has been credited with INR 1,000.00 on 05-Jul-26 towards UPI Ref No 510123456789. Avl Bal Rs.6,000.00"
    );
    expect(ruleId).toBe("bob-credit-inr-upi-v1");
    expect(parsed.amount).toBe(1000);
    expect(parsed.type).toBe("CREDIT");
    expect(parsed.merchant).toBe("UPI CREDIT");
    expect(parsed.accountLast4).toBe("1234");
    expect(parsed.ref).toBe("510123456789");
  });

  it("parses a generic credit using 'credited with INR' phrasing", () => {
    const { parsed, ruleId } = parse(
      sender,
      "Dear Customer, your A/c XXXXXX1234 is credited with INR 70.00 on 05-Jul-26. Avl Bal Rs.5,070.00"
    );
    expect(ruleId).toBe("bob-credit-inr-generic-v1");
    expect(parsed.amount).toBe(70);
    expect(parsed.type).toBe("CREDIT");
    expect(parsed.accountLast4).toBe("1234");
  });

  it("parses a generic account credit", () => {
    const { parsed, ruleId } = parse(
      sender,
      "Dear Customer, Rs.1,500.00 Credited to your A/c XXXXXX1234 on 05-Jul-26. Avl Bal Rs.6,500.00-Bank of Baroda"
    );
    expect(ruleId).toBe("bob-generic-credit-v1");
    expect(parsed.amount).toBe(1500);
    expect(parsed.type).toBe("CREDIT");
    expect(parsed.accountLast4).toBe("1234");
  });

  it("parses an alternative credit-card spend shape", () => {
    const { parsed, ruleId } = parse(
      sender,
      "INR 1,500.00 spent on your BOBCARD ending 4321 at AMAZON. Avl Lmt: INR 45,000.00"
    );
    expect(ruleId).toBe("bob-card-spend-alt-v1");
    expect(parsed.amount).toBe(1500);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.merchant).toBe("AMAZON");
    expect(parsed.accountLast4).toBe("4321");
  });
});

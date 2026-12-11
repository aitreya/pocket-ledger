/// <reference types="jest" />
import { compileRule, type CompiledRule } from "@/ingestion/ruleEngine";
import { parseMessage } from "@/ingestion/parser";
import {
  JK_UPI_DEBIT_RULE,
  JK_UPI_CREDIT_RULE,
  JK_DEBIT_RULE,
  JK_CREDIT_RULE,
  JK_ATM_WITHDRAWAL_RULE,
} from "@/db/seedjkBank";

const rules: CompiledRule[] = [
  JK_UPI_DEBIT_RULE,
  JK_UPI_CREDIT_RULE,
  JK_DEBIT_RULE,
  JK_CREDIT_RULE,
  JK_ATM_WITHDRAWAL_RULE,
].flatMap((r) => {
  const c = compileRule(r);
  return c ? [c] : [];
});

const parse = (sender: string, body: string) => parseMessage(sender, body, rules);

describe("Jammu and Kashmir Bank (JK Bank)", () => {
  it("parses a UPI debit message", () => {
    const body =
      "Your A/c XXXXXXXX9651 has been debited by Rs.150.00 on 17-Sep-24 at 10:43 to merchant@okaxis via UPI. UPI Ref: 425678901234. Avl Bal is INR 20000.00";
    const { parsed, ruleId } = parse("AD-JKBANK-S", body);
    expect(ruleId).toBe("jk-upi-debit-v1");
    expect(parsed.amount).toBe(150);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.merchant).toBe("MERCHANT");
    expect(parsed.merchantNorm).toBe("MERCHANT");
    expect(parsed.accountLast4).toBe("9651");
    expect(parsed.ref).toBe("425678901234");
    expect(parsed.occurredAt).not.toBeNull();
  });

  it("parses a UPI credit message", () => {
    const body =
      "Your A/c XXXXXXXX9651 has been credited by INR 500.00 via UPI from JOHN DOE on 17-Sep-24 at 10:43. UPI Ref: 425678901235. Avl Bal is INR 20500.00";
    const { parsed, ruleId } = parse("JM-JKB-S", body);
    expect(ruleId).toBe("jk-upi-credit-v1");
    expect(parsed.amount).toBe(500);
    expect(parsed.type).toBe("CREDIT");
    expect(parsed.merchant).toBe("JOHN DOE");
    expect(parsed.merchantNorm).toBe("JOHN");
    expect(parsed.accountLast4).toBe("9651");
    expect(parsed.ref).toBe("425678901235");
    expect(parsed.occurredAt).not.toBeNull();
  });

  it("parses a standard debit message with towards", () => {
    const body =
      "Your A/c XXXXXXXX9651 has been debited by INR 2,500.00 on 17-Sep-24 at 10:43 towards Electricity Bill. Avl Bal is INR 20,000.00";
    const { parsed, ruleId } = parse("JKBANK", body);
    expect(ruleId).toBe("jk-debit-v1");
    expect(parsed.amount).toBe(2500);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.merchant).toBe("ELECTRICITY BILL");
    expect(parsed.merchantNorm).toBe("ELECTRICITY");
    expect(parsed.accountLast4).toBe("9651");
    expect(parsed.occurredAt).not.toBeNull();
  });

  it("parses a standard debit message with by", () => {
    const body =
      "Your A/c XXXXXXXX9651 has been debited by INR 1,200.50 on 17-Sep-24 at 10:43 by spent at SWIGGY. Avl Bal is INR 20,000.00";
    const { parsed, ruleId } = parse("JKBNK", body);
    expect(ruleId).toBe("jk-debit-v1");
    expect(parsed.amount).toBe(1200.5);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.merchant).toBe("SPENT AT SWIGGY");
    expect(parsed.merchantNorm).toBe("SPENT");
    expect(parsed.accountLast4).toBe("9651");
    expect(parsed.occurredAt).not.toBeNull();
  });

  it("parses a standard credit message", () => {
    const body =
      "Your A/c XXXXXXXX9651 has been credited by INR 15,000.00 on 17-Sep-24 at 10:43 by employer. Avl Bal is INR 40,000.00";
    const { parsed, ruleId } = parse("JKBANKL", body);
    expect(ruleId).toBe("jk-credit-v1");
    expect(parsed.amount).toBe(15000);
    expect(parsed.type).toBe("CREDIT");
    expect(parsed.merchant).toBe("EMPLOYER");
    expect(parsed.merchantNorm).toBe("EMPLOYER");
    expect(parsed.accountLast4).toBe("9651");
    expect(parsed.occurredAt).not.toBeNull();
  });

  it("parses an ATM withdrawal message", () => {
    const body =
      "Your A/c XXXXXXXX9651 has been debited by INR 10,000.00 on 17-Sep-24 at 10:43 for withdrawn at ATM. Avl Bal is INR 20,000.00";
    const { parsed, ruleId } = parse("AD-JKBANK-S", body);
    expect(ruleId).toBe("jk-atm-withdrawal-v1");
    expect(parsed.amount).toBe(10000);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.merchant).toBe("ATM");
    expect(parsed.merchantNorm).toBe("ATM");
    expect(parsed.accountLast4).toBe("9651");
    expect(parsed.occurredAt).not.toBeNull();
  });
});

/// <reference types="jest" />
import { compileRule, type CompiledRule } from "@/ingestion/ruleEngine";
import { parseMessage } from "@/ingestion/parser";
import { INDIAN_BANK_RULES } from "@/db/seedIndianBank";

const rules: CompiledRule[] = INDIAN_BANK_RULES.flatMap((r) => {
  const c = compileRule(r);
  return c ? [c] : [];
});

const parse = (sender: string, body: string) => parseMessage(sender, body, rules);

describe("Indian Bank Parser Rules", () => {
  it("parses a UPI payment / debit (indian-upi-payment-v1)", () => {
    // UPI payment of Rs. 500
    const body = "UPI payment of Rs. 500.00 from A/c XX1234 on 07-07-26 to SWIGGY. UPI Ref no 917477824021. Bal Rs.10000.00";
    const { parsed, ruleId } = parse("AD-INDBNK-S", body);
    expect(ruleId).toBe("indian-upi-payment-v1");
    expect(parsed.amount).toBe(500);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.merchant).toBe("SWIGGY");
    expect(parsed.accountLast4).toBe("1234");
    expect(parsed.ref).toBe("917477824021");
    expect(parsed.occurredAt).not.toBeNull();
  });

  it("parses a general debit transaction (indian-debit-v1)", () => {
    // debited Rs. 19000.00
    const body = "Dear Customer, A/c *5678 has been debited Rs. 19,000.00 on 07-07-2026 to AMAZON PAY. Ref No. 9876543210. Avl Bal Rs. 50000.00";
    const { parsed, ruleId } = parse("AX-INDBNK-S", body);
    expect(ruleId).toBe("indian-debit-v1");
    expect(parsed.amount).toBe(19000);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.merchant).toBe("AMAZON PAY");
    expect(parsed.accountLast4).toBe("5678");
    expect(parsed.ref).toBe("9876543210");
    expect(parsed.occurredAt).not.toBeNull();
  });

  it("parses a credit transaction Layout A (indian-credit-v1)", () => {
    // credited Rs. 5000.00
    const body = "A/c XX4321 credited Rs. 5000.00 on 07-07-26 from JOHN DOE. UPI:515314436916. Bal- Rs. 15000.00";
    const { parsed, ruleId } = parse("INDBNK", body);
    expect(ruleId).toBe("indian-credit-v1");
    expect(parsed.amount).toBe(5000);
    expect(parsed.type).toBe("CREDIT");
    expect(parsed.merchant).toBe("JOHN DOE");
    expect(parsed.accountLast4).toBe("4321");
    expect(parsed.ref).toBe("515314436916");
    expect(parsed.occurredAt).not.toBeNull();
  });

  it("parses a credit transaction Layout B (indian-credit-v2)", () => {
    // Rs.589.00 credited to
    const body = "Rs.589.00 credited to A/c XX4321 on 07-07-26 from SURESH NAIR. UPI:515314436917. Total Bal : Rs. 20000.00";
    const { parsed, ruleId } = parse("INDIAN", body);
    expect(ruleId).toBe("indian-credit-v2");
    expect(parsed.amount).toBe(589);
    expect(parsed.type).toBe("CREDIT");
    expect(parsed.merchant).toBe("SURESH NAIR");
    expect(parsed.accountLast4).toBe("4321");
    expect(parsed.ref).toBe("515314436917");
    expect(parsed.occurredAt).not.toBeNull();
  });

  it("parses an ATM withdrawal at a location (indian-atm-withdrawal-v1)", () => {
    // withdrawn Rs. 2000
    const body = "Rs. 2,000.00 withdrawn from A/c XX8765 through ATM at T NAGAR CHENNAI on 07-07-26. Available Balance: Rs. 12000.00";
    const { parsed, ruleId } = parse("AX-INDBNK-S", body);
    expect(ruleId).toBe("indian-atm-withdrawal-v1");
    expect(parsed.amount).toBe(2000);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.merchant).toBe("T NAGAR CHENNAI");
    expect(parsed.accountLast4).toBe("8765");
    expect(parsed.occurredAt).not.toBeNull();
  });

  it("parses an ATM withdrawal without location (indian-atm-withdrawal-v1)", () => {
    const body = "Rs. 2,000.00 withdrawn from A/c XX8765 through ATM on 07-07-26. Avl Bal- Rs. 12000.00";
    const { parsed, ruleId } = parse("AX-INDBNK-S", body);
    expect(ruleId).toBe("indian-atm-withdrawal-v1");
    expect(parsed.amount).toBe(2000);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.merchant).toBe("ATM Withdrawal");
    expect(parsed.accountLast4).toBe("8765");
    expect(parsed.occurredAt).not.toBeNull();
  });
});

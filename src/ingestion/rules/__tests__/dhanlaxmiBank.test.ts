/// <reference types="jest" />
import { compileRule, type CompiledRule } from "@/ingestion/ruleEngine";
import { parseMessage } from "@/ingestion/parser";
import {
  DHANLAXMI_UPI_DEBIT_RULE,
  DHANLAXMI_UPI_CREDIT_RULE,
  DHANLAXMI_INTERNAL_DEBIT_RULE,
  DHANLAXMI_INTERNAL_CREDIT_RULE,
} from "@/db/seeddhanlaxmiBank";

const rules: CompiledRule[] = [
  DHANLAXMI_UPI_DEBIT_RULE,
  DHANLAXMI_UPI_CREDIT_RULE,
  DHANLAXMI_INTERNAL_DEBIT_RULE,
  DHANLAXMI_INTERNAL_CREDIT_RULE,
].flatMap((r) => {
  const c = compileRule(r);
  return c ? [c] : [];
});

const parse = (sender: string, body: string) => parseMessage(sender, body, rules);

describe("Dhanlaxmi Bank", () => {
  it("parses a UPI debit message with merchant", () => {
    const body =
      'INR 20.00 is debited from A/c XXXX1234 on 28-NOV-2025 - "UPI TXN: /675325120952-MR /Payment from PhonePe/"';
    const { parsed, ruleId } = parse("TL-DHANBK-S", body);
    expect(ruleId).toBe("dhanlaxmi-upi-debit-v1");
    expect(parsed.amount).toBe(20);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.merchant).toBe("PHONEPE");
    expect(parsed.merchantNorm).toBe("PHONEPE");
    expect(parsed.accountLast4).toBe("1234");
    expect(parsed.ref).toBe("675325120952");
    expect(parsed.occurredAt).not.toBeNull();
  });

  it("parses a UPI credit message with merchant", () => {
    const body =
      "INR 10.00 is credited to A/c XXXX1234 on 24-APR-2025 - UPI TXN: /675325120952-MR /payment on GooglePay/";
    const { parsed, ruleId } = parse("VM-DHANBK", body);
    expect(ruleId).toBe("dhanlaxmi-upi-credit-v1");
    expect(parsed.amount).toBe(10);
    expect(parsed.type).toBe("CREDIT");
    expect(parsed.merchant).toBe("GOOGLEPAY");
    expect(parsed.merchantNorm).toBe("GOOGLEPAY");
    expect(parsed.accountLast4).toBe("1234");
    expect(parsed.ref).toBe("675325120952");
    expect(parsed.occurredAt).not.toBeNull();
  });

  it("parses a UPI debit message without merchant", () => {
    const body =
      'INR 150.00 is debited from A/c XXXX1234 on 28-NOV-2025 - "UPI TXN: /675325120952"';
    const { parsed, ruleId } = parse("TL-DHANBK-S", body);
    expect(ruleId).toBe("dhanlaxmi-upi-debit-v1");
    expect(parsed.amount).toBe(150);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.merchant).toBe("UPI PAYMENT");
    expect(parsed.merchantNorm).toBe("UPI");
    expect(parsed.accountLast4).toBe("1234");
    expect(parsed.ref).toBe("675325120952");
    expect(parsed.occurredAt).not.toBeNull();
  });

  it("parses an internal debit message", () => {
    const body = "Your a/c no. XXXXXXXX1234 is debited for Rs.10.00 on 24-04-25";
    const { parsed, ruleId } = parse("VM-DHANBK", body);
    expect(ruleId).toBe("dhanlaxmi-internal-debit-v1");
    expect(parsed.amount).toBe(10);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.merchant).toBe("INTERNAL TRANSFER");
    expect(parsed.merchantNorm).toBe("INTERNAL");
    expect(parsed.accountLast4).toBe("1234");
    expect(parsed.occurredAt).not.toBeNull();
  });

  it("parses an internal credit message", () => {
    const body = "Your a/c no. XXXXXXXX1234 is credited for Rs.500.50 on 24-04-2025";
    const { parsed, ruleId } = parse("DHANLAXMI", body);
    expect(ruleId).toBe("dhanlaxmi-internal-credit-v1");
    expect(parsed.amount).toBe(500.5);
    expect(parsed.type).toBe("CREDIT");
    expect(parsed.merchant).toBe("INTERNAL TRANSFER");
    expect(parsed.merchantNorm).toBe("INTERNAL");
    expect(parsed.accountLast4).toBe("1234");
    expect(parsed.occurredAt).not.toBeNull();
  });
});

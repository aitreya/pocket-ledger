/// <reference types="jest" />
import { compileRule, runCompiledRule } from "@/ingestion/ruleEngine";
import {
  JIO_PAYMENTS_UPI_DEBIT_RULE,
  JIO_PAYMENTS_UPI_CREDIT_RULE,
  JIO_PAYMENTS_SENT_FROM_WITH_MERCHANT_RULE,
  JIO_PAYMENTS_SENT_FROM_FALLBACK_RULE,
} from "@/db/seedjioPaymentsBank";

const rules = [
  JIO_PAYMENTS_UPI_DEBIT_RULE,
  JIO_PAYMENTS_UPI_CREDIT_RULE,
  JIO_PAYMENTS_SENT_FROM_WITH_MERCHANT_RULE,
  JIO_PAYMENTS_SENT_FROM_FALLBACK_RULE,
].map((r) => {
  const c = compileRule(r);
  if (!c) throw new Error(`Failed to compile rule: ${r.id}`);
  return c;
});

function parseMessage(sender: string, body: string) {
  for (const rule of rules) {
    const res = runCompiledRule(rule, sender, body);
    if (res) {
      return { parsed: res, ruleId: rule.id };
    }
  }
  return { parsed: null, ruleId: null };
}

describe("Jio Payments Bank Parser Rules", () => {
  const sender = "JIOPBS";

  it("parses a UPI debit message", () => {
    const body = "JPB A/c x4288 debited with Rs. 500.00 on 07-07-2026 12:30:15 via UPI/DR/520300007125/AMAN KUM.";
    const { parsed, ruleId } = parseMessage(sender, body);
    expect(ruleId).toBe("jioPayments-upi-debit-v1");
    expect(parsed).not.toBeNull();
    expect(parsed!.amount).toBe(500);
    expect(parsed!.type).toBe("DEBIT");
    expect(parsed!.merchant).toBe("AMAN KUM");
    expect(parsed!.accountLast4).toBe("4288");
    expect(parsed!.ref).toBe("520300007125");
    expect(parsed!.occurredAt).not.toBeNull();
  });

  it("parses a UPI debit message without date", () => {
    const body = "JPB A/c x9999 debited with Rs.1500.00 via UPI/DR/123456789012/Zomato";
    const { parsed, ruleId } = parseMessage(sender, body);
    expect(ruleId).toBe("jioPayments-upi-debit-v1");
    expect(parsed).not.toBeNull();
    expect(parsed!.amount).toBe(1500);
    expect(parsed!.type).toBe("DEBIT");
    expect(parsed!.merchant).toBe("ZOMATO");
    expect(parsed!.accountLast4).toBe("9999");
    expect(parsed!.ref).toBe("123456789012");
  });

  it("parses a UPI credit message", () => {
    const body = "JPB A/c x4288 credited with Rs.1670.00 on 07-07-2026 12:30:15 via UPI/CR/700003371002/AMAN KU.";
    const { parsed, ruleId } = parseMessage(sender, body);
    expect(ruleId).toBe("jioPayments-upi-credit-v1");
    expect(parsed).not.toBeNull();
    expect(parsed!.amount).toBe(1670);
    expect(parsed!.type).toBe("CREDIT");
    expect(parsed!.merchant).toBe("AMAN KU");
    expect(parsed!.accountLast4).toBe("4288");
    expect(parsed!.ref).toBe("700003371002");
    expect(parsed!.occurredAt).not.toBeNull();
  });

  it("parses a UPI credit message with comma in amount", () => {
    const body = "JPB A/c x1111 is credited with Rs. 10,000.50 via UPI/CR/987654321098/Swiggy.";
    const { parsed, ruleId } = parseMessage(sender, body);
    expect(ruleId).toBe("jioPayments-upi-credit-v1");
    expect(parsed).not.toBeNull();
    expect(parsed!.amount).toBe(10000.5);
    expect(parsed!.type).toBe("CREDIT");
    expect(parsed!.merchant).toBe("SWIGGY");
    expect(parsed!.accountLast4).toBe("1111");
    expect(parsed!.ref).toBe("987654321098");
  });

  it("parses a sent from message with merchant", () => {
    const body = "Rs. 1170.00 Sent from JPB A/c x4288 to AMAN KUM on 07-07-26.";
    const { parsed, ruleId } = parseMessage(sender, body);
    expect(ruleId).toBe("jioPayments-sent-from-with-merchant-v1");
    expect(parsed).not.toBeNull();
    expect(parsed!.amount).toBe(1170);
    expect(parsed!.type).toBe("DEBIT");
    expect(parsed!.merchant).toBe("AMAN KUM");
    expect(parsed!.accountLast4).toBe("4288");
    expect(parsed!.occurredAt).not.toBeNull();
  });

  it("parses a sent from fallback message", () => {
    const body = "Rs. 1170.00 Sent from JPB A/c x4288 on 07-07-26.";
    const { parsed, ruleId } = parseMessage(sender, body);
    expect(ruleId).toBe("jioPayments-sent-from-fallback-v1");
    expect(parsed).not.toBeNull();
    expect(parsed!.amount).toBe(1170);
    expect(parsed!.type).toBe("DEBIT");
    expect(parsed!.merchant).toBe("Money Transfer");
    expect(parsed!.accountLast4).toBe("4288");
    expect(parsed!.occurredAt).not.toBeNull();
  });
});

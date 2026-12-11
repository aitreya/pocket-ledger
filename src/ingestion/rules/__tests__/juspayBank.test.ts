/// <reference types="jest" />
import { parseMessage } from "@/ingestion/parser";
import { compileRule, type CompiledRule } from "@/ingestion/ruleEngine";
import {
  JUSPAY_BANK_RULES,
  JUSPAY_WALLET_DEBIT_RULE,
  JUSPAY_WALLET_PAYMENT_RULE,
  JUSPAY_WALLET_CREDIT_RULE,
} from "@/db/seedJuspayBank";

// Compile the seed rules the same way the app does at runtime.
const rules: CompiledRule[] = JUSPAY_BANK_RULES.flatMap((r) => {
  const c = compileRule(r);
  return c ? [c] : [];
});
const parse = (sender: string, body: string) => parseMessage(sender, body, rules);

describe("Juspay/Amazon Pay Bank rules compile", () => {
  it("compiles every seed rule", () => {
    for (const r of JUSPAY_BANK_RULES) {
      expect(compileRule(r)).not.toBeNull();
    }
  });
});

describe("Juspay/Amazon Pay Wallet debit", () => {
  const sender = "AD-APAY-S";

  it("parses a wallet debit transaction", () => {
    const { parsed, ruleId } = parse(
      sender,
      "Your Apay Wallet balance is debited for INR 150.00 successful at Zomato on 07-07-2026. Updated Balance is INR 500.00. Transaction Reference Number is 123456789012"
    );
    expect(ruleId).toBe(JUSPAY_WALLET_DEBIT_RULE.id);
    expect(parsed.amount).toBe(150);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.merchant).toBe("ZOMATO");
    expect(parsed.ref).toBe("123456789012");
    expect(parsed.occurredAt).not.toBeNull();
  });

  it("parses a wallet debit transaction with comma amount and alternative reference format", () => {
    const { parsed, ruleId } = parse(
      "XX-JUSPAY-T",
      "Your Apay Wallet balance is debited for INR 1,250.50 successful at Swiggy on 06-07-2026. Updated Balance is INR 100.00. Reference No: 987654321012"
    );
    expect(ruleId).toBe(JUSPAY_WALLET_DEBIT_RULE.id);
    expect(parsed.amount).toBe(1250.5);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.merchant).toBe("SWIGGY");
    expect(parsed.ref).toBe("987654321012");
    expect(parsed.occurredAt).not.toBeNull();
  });
});

describe("Juspay/Amazon Pay Wallet payment", () => {
  const sender = "AMAZON PAY";

  it("parses a wallet payment", () => {
    const { parsed, ruleId } = parse(
      sender,
      "Payment of Rs 250.00 using Apay Balance successful at Zepto on 07-07-2026. Reference No: 123456789012"
    );
    expect(ruleId).toBe(JUSPAY_WALLET_PAYMENT_RULE.id);
    expect(parsed.amount).toBe(250);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.merchant).toBe("ZEPTO");
    expect(parsed.ref).toBe("123456789012");
    expect(parsed.occurredAt).not.toBeNull();
  });

  it("parses a wallet payment with alternative reference format and multi-word merchant", () => {
    const { parsed, ruleId } = parse(
      "AD-APAY-S",
      "Payment of Rs 1,200 using Apay Balance successful at Reliance Smart on 05-07-2026. Transaction Reference Number is 888877776666"
    );
    expect(ruleId).toBe(JUSPAY_WALLET_PAYMENT_RULE.id);
    expect(parsed.amount).toBe(1200);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.merchant).toBe("RELIANCE SMART");
    expect(parsed.ref).toBe("888877776666");
    expect(parsed.occurredAt).not.toBeNull();
  });
});

describe("Juspay/Amazon Pay Wallet credit", () => {
  const sender = "XX-JUSPAY-T";

  it("parses a wallet refund with fallback/const merchant", () => {
    const { parsed, ruleId } = parse(
      sender,
      "Rs 100.00 refunded to your Apay Wallet on 07-07-2026. Reference No: 123456789012"
    );
    expect(ruleId).toBe(JUSPAY_WALLET_CREDIT_RULE.id);
    expect(parsed.amount).toBe(100);
    expect(parsed.type).toBe("CREDIT");
    expect(parsed.merchant).toBe("AMAZON PAY");
    expect(parsed.ref).toBe("123456789012");
    expect(parsed.occurredAt).not.toBeNull();
  });

  it("parses a wallet credit with merchant in body", () => {
    const { parsed, ruleId } = parse(
      "AD-APAY-S",
      "INR 50.00 received in your Apay Wallet from Flipkart on 07-07-2026. Transaction Reference Number is 888899991111"
    );
    expect(ruleId).toBe(JUSPAY_WALLET_CREDIT_RULE.id);
    expect(parsed.amount).toBe(50);
    expect(parsed.type).toBe("CREDIT");
    expect(parsed.merchant).toBe("FLIPKART");
    expect(parsed.ref).toBe("888899991111");
    expect(parsed.occurredAt).not.toBeNull();
  });
});

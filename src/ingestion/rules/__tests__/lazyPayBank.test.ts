/// <reference types="jest" />
import { parseMessage } from "@/ingestion/parser";
import { compileRule, type CompiledRule } from "@/ingestion/ruleEngine";
import {
  LAZYPAY_BANK_RULES,
  LAZYPAY_MERCHANT_SPEND_RULE,
  LAZYPAY_STATEMENT_REPAYMENT_RULE,
  LAZYPAY_THANKS_PAYMENT_RULE,
} from "@/db/seedlazyPayBank";

// Compile the seed rules the same way the app does at runtime.
const rules: CompiledRule[] = LAZYPAY_BANK_RULES.flatMap((r) => {
  const c = compileRule(r);
  return c ? [c] : [];
});
const parse = (sender: string, body: string) => parseMessage(sender, body, rules);

describe("LazyPay rules compile", () => {
  it("compiles every seed rule", () => {
    for (const r of LAZYPAY_BANK_RULES) {
      expect(compileRule(r)).not.toBeNull();
    }
  });
});

describe("LazyPay Merchant Spend", () => {
  const sender = "BP-LZYPAY-S";

  it("parses a merchant spend with txn ID", () => {
    const { parsed, ruleId } = parse(
      sender,
      "Your payment of Rs. 235.76 for txn TXN512924131 on Zepto was successful."
    );
    expect(ruleId).toBe(LAZYPAY_MERCHANT_SPEND_RULE.id);
    expect(parsed.amount).toBe(235.76);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.merchant).toBe("ZEPTO");
    expect(parsed.ref).toBe("TXN512924131");
  });

  it("parses a merchant spend without txn ID", () => {
    const { parsed, ruleId } = parse(
      sender,
      "payment of Rs.120 on Swiggy was successful."
    );
    expect(ruleId).toBe(LAZYPAY_MERCHANT_SPEND_RULE.id);
    expect(parsed.amount).toBe(120);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.merchant).toBe("SWIGGY");
    expect(parsed.ref).toBeNull();
  });
});

describe("LazyPay Statement Repayment", () => {
  const sender = "JD-LZYPAY-S";

  it("parses a statement repayment without txn ID", () => {
    const { parsed, ruleId } = parse(
      sender,
      "Your payment of Rs. 1,500.00 against your LazyPay statement was successful."
    );
    expect(ruleId).toBe(LAZYPAY_STATEMENT_REPAYMENT_RULE.id);
    expect(parsed.amount).toBe(1500);
    expect(parsed.type).toBe("CREDIT");
    expect(parsed.merchant).toBe("LazyPay Repayment");
    expect(parsed.ref).toBeNull();
  });

  it("parses a statement repayment with txn ID", () => {
    const { parsed, ruleId } = parse(
      sender,
      "payment of Rs. 500 for txn TXN9999 against your LazyPay statement"
    );
    expect(ruleId).toBe(LAZYPAY_STATEMENT_REPAYMENT_RULE.id);
    expect(parsed.amount).toBe(500);
    expect(parsed.type).toBe("CREDIT");
    expect(parsed.merchant).toBe("LazyPay Repayment");
    expect(parsed.ref).toBe("TXN9999");
  });
});

describe("LazyPay Thanks Payment", () => {
  const sender = "JM-LAZYPAY-S";

  it("parses a thanks payment without txn ID", () => {
    const { parsed, ruleId } = parse(
      sender,
      "Thanks for your payment of Rs. 1,500.00."
    );
    expect(ruleId).toBe(LAZYPAY_THANKS_PAYMENT_RULE.id);
    expect(parsed.amount).toBe(1500);
    expect(parsed.type).toBe("CREDIT");
    expect(parsed.merchant).toBe("LazyPay");
    expect(parsed.ref).toBeNull();
  });

  it("parses a thanks payment with txn ID", () => {
    const { parsed, ruleId } = parse(
      sender,
      "Thanks for your payment of Rs. 500 for txn TXN12345"
    );
    expect(ruleId).toBe(LAZYPAY_THANKS_PAYMENT_RULE.id);
    expect(parsed.amount).toBe(500);
    expect(parsed.type).toBe("CREDIT");
    expect(parsed.merchant).toBe("LazyPay");
    expect(parsed.ref).toBe("TXN12345");
  });
});

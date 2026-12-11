/// <reference types="jest" />
import { parseMessage } from "@/ingestion/parser";
import { compileRule, type CompiledRule } from "@/ingestion/ruleEngine";
import {
  JIOPAY_BANK_RULES,
  JIOPAY_RECHARGE_RULE,
  JIOPAY_SPECIFIC_RECHARGE_RULE,
  JIOPAY_GENERAL_RECHARGE_RULE,
  JIOPAY_MERCHANT_PAYMENT_RULE,
  JIOPAY_BILL_PAYMENT_RULE,
} from "@/db/seedjioPayBank";

// Compile the seed rules the same way the app does at runtime.
const rules: CompiledRule[] = JIOPAY_BANK_RULES.flatMap((r) => {
  const c = compileRule(r);
  return c ? [c] : [];
});
const parse = (sender: string, body: string) => parseMessage(sender, body, rules);

describe("JioPay rules compile", () => {
  it("compiles every seed rule", () => {
    for (const r of JIOPAY_BANK_RULES) {
      expect(compileRule(r)).not.toBeNull();
    }
  });
});

describe("JioPay Recharge parsing", () => {
  const sender = "JA-JIOPAY-S";

  it("parses Jio Recharge", () => {
    const { parsed, ruleId } = parse(
      sender,
      "Recharge successful for Jio Number: 9876543210. Plan Name : 249.00. Transaction ID: BR000CAUBYON"
    );
    expect(ruleId).toBe(JIOPAY_RECHARGE_RULE.id);
    expect(parsed.amount).toBe(249);
    expect(parsed.type).toBe("CREDIT");
    expect(parsed.merchant).toBe("Jio Recharge");
    expect(parsed.ref).toBe("BR000CAUBYON");
  });

  it("parses specific recharge (Mobile)", () => {
    const { parsed, ruleId } = parse(
      sender,
      "Mobile Recharge successful of Rs. 249.00. Transaction ID: BR000CAUBYON"
    );
    expect(ruleId).toBe(JIOPAY_SPECIFIC_RECHARGE_RULE.id);
    expect(parsed.amount).toBe(249);
    expect(parsed.type).toBe("CREDIT");
    expect(parsed.merchant).toBe("MOBILE RECHARGE");
    expect(parsed.ref).toBe("BR000CAUBYON");
  });

  it("parses general recharge", () => {
    const { parsed, ruleId } = parse(
      sender,
      "Recharge successful. Rs. 200.00. Transaction ID: BR000CAUBYON"
    );
    expect(ruleId).toBe(JIOPAY_GENERAL_RECHARGE_RULE.id);
    expect(parsed.amount).toBe(200);
    expect(parsed.type).toBe("CREDIT");
    expect(parsed.merchant).toBe("Recharge");
    expect(parsed.ref).toBe("BR000CAUBYON");
  });
});

describe("JioPay Merchant Payment parsing", () => {
  const sender = "JM-JIOPAY";

  it("parses merchant payment with dot separator and transaction ID", () => {
    const { parsed, ruleId } = parse(
      sender,
      "Payment successful to Swiggy. Rs. 150.00. Transaction ID: BR000CAUBYON"
    );
    expect(ruleId).toBe(JIOPAY_MERCHANT_PAYMENT_RULE.id);
    expect(parsed.amount).toBe(150);
    expect(parsed.type).toBe("CREDIT");
    expect(parsed.merchant).toBe("SWIGGY");
    expect(parsed.ref).toBe("BR000CAUBYON");
  });

  it("parses merchant payment with 'of' separator and no transaction ID", () => {
    const { parsed, ruleId } = parse(
      sender,
      "Payment successful to Swiggy of Rs. 150.00."
    );
    expect(ruleId).toBe(JIOPAY_MERCHANT_PAYMENT_RULE.id);
    expect(parsed.amount).toBe(150);
    expect(parsed.type).toBe("CREDIT");
    expect(parsed.merchant).toBe("SWIGGY");
    expect(parsed.ref).toBeNull();
  });
});

describe("JioPay Bill Payment parsing", () => {
  const sender = "JA-JIOPAY-T";

  it("parses bill payment confirmation", () => {
    const { parsed, ruleId } = parse(
      sender,
      "Payment of Rs. 1,200.00 has been received for electricity bill payment. Transaction ID: BR000CAUBYON"
    );
    expect(ruleId).toBe(JIOPAY_BILL_PAYMENT_RULE.id);
    expect(parsed.amount).toBe(1200);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.merchant).toBe("ELECTRICITY");
    expect(parsed.ref).toBe("BR000CAUBYON");
  });
});

/// <reference types="jest" />
import { compileRule, type CompiledRule } from "@/ingestion/ruleEngine";
import { CASHFREE_CONFIRM_RULE } from "@/db/seedcashfreeBank";
import { parseMessage } from "@/ingestion/parser";

const rules: CompiledRule[] = [
  compileRule(CASHFREE_CONFIRM_RULE)!,
].filter(Boolean);

const parse = (sender: string, body: string) => parseMessage(sender, body, rules);

describe("Cashfree Rules", () => {
  it("should parse a standard Cashfree payment confirmation with reference ID", () => {
    const sms = "Payment INR 50.00 (ID:1234567890) confirmed for order #abc_123 on MerchantName. Powered by Cashfree";
    const { parsed, ruleId } = parse("VK-CSHfre-S", sms);
    expect(ruleId).toBe("cashfree-confirm-v1");
    expect(parsed.amount).toBe(50);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.merchant).toBe("MERCHANTNAME");
    expect(parsed.ref).toBe("1234567890");
    expect(parsed.accountLast4).toBeNull();
  });

  it("should parse Cashfree payment confirmation with commas in amount and alpha-numeric ID", () => {
    const sms = "Payment INR 2,500.50 (ID:CF12345XYZ) confirmed for order #ORD-999 on Swiggy. Powered by Cashfree";
    const { parsed, ruleId } = parse("JD-CSHfre-T", sms);
    expect(ruleId).toBe("cashfree-confirm-v1");
    expect(parsed.amount).toBe(2500.5);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.merchant).toBe("SWIGGY");
    expect(parsed.ref).toBe("CF12345XYZ");
    expect(parsed.accountLast4).toBeNull();
  });

  it("should parse Cashfree payment confirmation without reference ID", () => {
    const sms = "Payment INR 100 confirmed for order #123 on Zomato. Powered by Cashfree";
    const { parsed, ruleId } = parse("CSHFRE", sms);
    expect(ruleId).toBe("cashfree-confirm-v1");
    expect(parsed.amount).toBe(100);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.merchant).toBe("ZOMATO");
    expect(parsed.ref).toBeNull();
    expect(parsed.accountLast4).toBeNull();
  });
});

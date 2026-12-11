/// <reference types="jest" />
import { compileRule, type CompiledRule } from "@/ingestion/ruleEngine";
import { EQUITAS_UPI_DEBIT_RULE, EQUITAS_UPI_CREDIT_RULE } from "@/db/seedequitasBank";
import { parseMessage } from "@/ingestion/parser";

const rules: CompiledRule[] = [
  compileRule(EQUITAS_UPI_DEBIT_RULE)!,
  compileRule(EQUITAS_UPI_CREDIT_RULE)!,
].filter(Boolean);

const parse = (sender: string, body: string) => parseMessage(sender, body, rules);

describe("Equitas Small Finance Bank Rules", () => {
  describe("UPI Debit", () => {
    it("should parse UPI debit message with Ref ID", () => {
      const sms = "INR 150.00 debited via UPI from Equitas A/c 12XX -Ref:571987071234 on 19-12-25 to SWIGGY. Avl Bal is INR 12,345.67";
      const { parsed, ruleId } = parse("XX-EQUTAS-S", sms);
      expect(ruleId).toBe("equitas-upi-debit-v1");
      expect(parsed.amount).toBe(150);
      expect(parsed.type).toBe("DEBIT");
      expect(parsed.merchant).toBe("SWIGGY");
      expect(parsed.accountLast4).toBe("12");
      expect(parsed.ref).toBe("571987071234");
      expect(parsed.occurredAt).not.toBeNull();
    });

    it("should parse UPI debit message with optional prefix A/c", () => {
      const sms = "INR 2,500.50 debited via UPI from A/c 9876 -Ref:987654321012 on 20-11-26 to AMAZON. Not U? Call 1800.";
      const { parsed, ruleId } = parse("XX-EQUITA-S", sms);
      expect(ruleId).toBe("equitas-upi-debit-v1");
      expect(parsed.amount).toBe(2500.5);
      expect(parsed.type).toBe("DEBIT");
      expect(parsed.merchant).toBe("AMAZON");
      expect(parsed.accountLast4).toBe("9876");
      expect(parsed.ref).toBe("987654321012");
      expect(parsed.occurredAt).not.toBeNull();
    });
  });

  describe("UPI Credit", () => {
    it("should parse UPI credit message with Ref ID", () => {
      const sms = "INR 500.00 credited via UPI to Equitas A/c 12XX -Ref:1234 on 19-12-25 from JOHN DOE. Avl Bal is INR 15,000.00";
      const { parsed, ruleId } = parse("XX-EQUITS-S", sms);
      expect(ruleId).toBe("equitas-upi-credit-v1");
      expect(parsed.amount).toBe(500);
      expect(parsed.type).toBe("CREDIT");
      expect(parsed.merchant).toBe("JOHN DOE");
      expect(parsed.accountLast4).toBe("12");
      expect(parsed.ref).toBe("1234");
      expect(parsed.occurredAt).not.toBeNull();
    });

    it("should parse UPI credit message with optional prefix A/c", () => {
      const sms = "INR 10,000.00 credited via UPI to A/c 5432 -Ref:ABCDE123 on 05-06-2026 from GOOGLE PAY. Avl Bal is INR 25,000.00";
      const { parsed, ruleId } = parse("EQUITA", sms);
      expect(ruleId).toBe("equitas-upi-credit-v1");
      expect(parsed.amount).toBe(10000);
      expect(parsed.type).toBe("CREDIT");
      expect(parsed.merchant).toBe("GOOGLE PAY");
      expect(parsed.accountLast4).toBe("5432");
      expect(parsed.ref).toBe("ABCDE123");
      expect(parsed.occurredAt).not.toBeNull();
    });
  });
});

/// <reference types="jest" />
import { compileRule, runCompiledRule } from "@/ingestion/ruleEngine";
import {
  UTKARSH_SUPERCARD_UPI_SPEND_RULE,
  UTKARSH_SUPERCARD_SPEND_RULE,
  UTKARSH_SUPERCARD_UPI_PAYMENT_RULE,
  UTKARSH_ACCOUNT_DEBIT_RULE,
  UTKARSH_ACCOUNT_CREDIT_RULE,
} from "../../../db/seedUtkarshBank";

const rules = [
  UTKARSH_SUPERCARD_UPI_SPEND_RULE,
  UTKARSH_SUPERCARD_SPEND_RULE,
  UTKARSH_SUPERCARD_UPI_PAYMENT_RULE,
  UTKARSH_ACCOUNT_DEBIT_RULE,
  UTKARSH_ACCOUNT_CREDIT_RULE,
].map((r) => {
  const c = compileRule(r);
  if (!c) {
    throw new Error(`Failed to compile rule: ${r.id}`);
  }
  return c;
});

const parse = (sender: string, body: string) => {
  for (const rule of rules) {
    const result = runCompiledRule(rule, sender, body);
    if (result) {
      return { parsed: result, ruleId: rule.id };
    }
  }
  return { parsed: null, ruleId: null };
};

describe("Utkarsh Bank Parser Rules", () => {
  const sender = "AD-UTKSPR";

  describe("SuperCard UPI Spend", () => {
    it("parses a UPI spend with a dash separator", () => {
      const body = "Spent Rs. 4,500.50 on your SuperCard XX7890 for UPI - Swiggy on 07-07-2026";
      const { parsed, ruleId } = parse(sender, body);
      expect(ruleId).toBe("utkarsh-supercard-upi-spend-v1");
      expect(parsed).not.toBeNull();
      expect(parsed!.amount).toBe(4500.5);
      expect(parsed!.type).toBe("DEBIT");
      expect(parsed!.merchant).toBe("SWIGGY");
      expect(parsed!.accountLast4).toBe("7890");
      expect(parsed!.occurredAt).not.toBeNull();
    });

    it("parses a UPI spend with no spaces around dash", () => {
      const body = "Spent INR 150 on SuperCard XX1234 for UPI-Zomato on 07/07/26";
      const { parsed, ruleId } = parse(sender, body);
      expect(ruleId).toBe("utkarsh-supercard-upi-spend-v1");
      expect(parsed).not.toBeNull();
      expect(parsed!.amount).toBe(150);
      expect(parsed!.type).toBe("DEBIT");
      expect(parsed!.merchant).toBe("ZOMATO");
      expect(parsed!.accountLast4).toBe("1234");
      expect(parsed!.occurredAt).not.toBeNull();
    });
  });

  describe("SuperCard Spend (Standard)", () => {
    it("parses standard credit card spend", () => {
      const body = "Spent Rs.250 on SuperCard XX1234 at Amazon on 07-07-2026";
      const { parsed, ruleId } = parse(sender, body);
      expect(ruleId).toBe("utkarsh-supercard-spend-v1");
      expect(parsed).not.toBeNull();
      expect(parsed!.amount).toBe(250);
      expect(parsed!.type).toBe("DEBIT");
      expect(parsed!.merchant).toBe("AMAZON");
      expect(parsed!.accountLast4).toBe("1234");
      expect(parsed!.occurredAt).not.toBeNull();
    });
  });

  describe("SuperCard UPI Payment (Fallback)", () => {
    it("parses when merchant falls back to UPI Payment", () => {
      const body = "UPI payment of Rs.120.00 on SuperCard XX3456 on 07-07-26";
      const { parsed, ruleId } = parse(sender, body);
      expect(ruleId).toBe("utkarsh-supercard-upi-payment-v1");
      expect(parsed).not.toBeNull();
      expect(parsed!.amount).toBe(120);
      expect(parsed!.type).toBe("DEBIT");
      expect(parsed!.merchant).toBe("UPI Payment");
      expect(parsed!.accountLast4).toBe("3456");
      expect(parsed!.occurredAt).not.toBeNull();
    });
  });

  describe("Account Debit", () => {
    it("parses a bank account debit with a merchant and reference number", () => {
      const body = "Rs. 10,000.00 debited from A/c XX9999 to Ramesh Kumar on 07-07-2026 Ref 654321";
      const { parsed, ruleId } = parse("VM-UTKSFB", body);
      expect(ruleId).toBe("utkarsh-account-debit-v1");
      expect(parsed).not.toBeNull();
      expect(parsed!.amount).toBe(10000);
      expect(parsed!.type).toBe("DEBIT");
      expect(parsed!.merchant).toBe("RAMESH KUMAR");
      expect(parsed!.accountLast4).toBe("9999");
      expect(parsed!.ref).toBe("654321");
      expect(parsed!.occurredAt).not.toBeNull();
    });
  });

  describe("Account Credit", () => {
    it("parses a bank account credit with a merchant and reference number", () => {
      const body = "Rs 1,500 credited to account XX8888 from Employer on 07-07-26 Ref 789012";
      const { parsed, ruleId } = parse("VM-UTKARSH", body);
      expect(ruleId).toBe("utkarsh-account-credit-v1");
      expect(parsed).not.toBeNull();
      expect(parsed!.amount).toBe(1500);
      expect(parsed!.type).toBe("CREDIT");
      expect(parsed!.merchant).toBe("EMPLOYER");
      expect(parsed!.accountLast4).toBe("8888");
      expect(parsed!.ref).toBe("789012");
      expect(parsed!.occurredAt).not.toBeNull();
    });
  });
});

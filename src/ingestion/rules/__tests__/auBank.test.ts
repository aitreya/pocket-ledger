/// <reference types="jest" />
import { parseMessage } from "@/ingestion/parser";
import { prefilter } from "@/ingestion/prefilter";
import { compileRule, type CompiledRule } from "@/ingestion/ruleEngine";
import { AU_BANK_RULES } from "@/db/seedAuBank";
import type { SenderAllowEntry } from "@/types";

const rules: CompiledRule[] = AU_BANK_RULES.flatMap((r) => {
  const c = compileRule(r);
  return c ? [c] : [];
});

const parse = (sender: string, body: string) => parseMessage(sender, body, rules);

const allow: SenderAllowEntry[] = [
  { id: "au-allow-1", pattern: "*AUBANK*", label: "AU Bank", enabled: true },
];

describe("AU Bank Prefilter", () => {
  it("rejects OTP messages", () => {
    const otp = "OTP is 123456 for transaction of INR 500.00 at Zomato on AU Bank Card ending 1234.";
    expect(prefilter("AD-AUBANK-T", otp, allow)).toBe(false);
  });

  it("accepts valid transaction messages", () => {
    const txn = "Debited INR 250.00 from A/c X1234 on 07-07-2026. Ref UPI/DR/512345678911/Zomato. Bal INR 5000.00";
    expect(prefilter("AD-AUBANK-T", txn, allow)).toBe(true);
  });
});

describe("AU Bank Parser Rules", () => {
  it("parses UPI Debit format 1 (ref is 2nd segment)", () => {
    const body = "Debited INR 250.00 from A/c X1234 on 07-07-2026. Ref UPI/DR/512345678911/Zomato/UTIB0000264/98765. Bal INR 5000.00";
    const { parsed, ruleId } = parse("AD-AUBANK-T", body);
    expect(ruleId).toBe("au-upi-debit-v1");
    expect(parsed.amount).toBe(250);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.accountLast4).toBe("1234");
    expect(parsed.ref).toBe("512345678911");
    expect(parsed.merchant).toBe("ZOMATO");
    expect(parsed.occurredAt).not.toBeNull();
  });

  it("parses UPI Debit format 2 (ref is 1st segment)", () => {
    const body = "Debited INR 500.00 from A/c X1234 on 07-07-2026. Ref UPI/512345678911/UPI/Payer Name(saving). Bal INR 10000.00";
    const { parsed, ruleId } = parse("AD-AUBANK-T", body);
    expect(ruleId).toBe("au-upi-debit-v2");
    expect(parsed.amount).toBe(500);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.accountLast4).toBe("1234");
    expect(parsed.ref).toBe("512345678911");
    expect(parsed.merchant).toBe("PAYER NAME");
    expect(parsed.occurredAt).not.toBeNull();
  });

  it("parses UPI Credit format 1 (ref is 2nd segment)", () => {
    const body = "Credited INR 1,500.00 to A/c X1234 on 07-07-2026. Ref UPI/CR/512345678911/Swiggy/UTIB0000264/98765. Bal INR 15000.00";
    const { parsed, ruleId } = parse("AD-AUBANK-T", body);
    expect(ruleId).toBe("au-upi-credit-v1");
    expect(parsed.amount).toBe(1500);
    expect(parsed.type).toBe("CREDIT");
    expect(parsed.accountLast4).toBe("1234");
    expect(parsed.ref).toBe("512345678911");
    expect(parsed.merchant).toBe("SWIGGY");
    expect(parsed.occurredAt).not.toBeNull();
  });

  it("parses UPI Credit format 2 (ref is 1st segment)", () => {
    const body = "Credited INR 5,000.00 to A/c X1234 on 07-07-2026. Ref UPI/512345678911/UPI/Payer Name(saving). Bal INR 20000.00";
    const { parsed, ruleId } = parse("AD-AUBANK-T", body);
    expect(ruleId).toBe("au-upi-credit-v2");
    expect(parsed.amount).toBe(5000);
    expect(parsed.type).toBe("CREDIT");
    expect(parsed.accountLast4).toBe("1234");
    expect(parsed.ref).toBe("512345678911");
    expect(parsed.merchant).toBe("PAYER NAME");
    expect(parsed.occurredAt).not.toBeNull();
  });

  it("parses short-form Dr INR UPI", () => {
    const body = "Dr. INR 100.00 from A/c XX1234 on 07-07-2026. Ref UPI/DR/512345678911/Zomato. Bal INR 5000.00";
    const { parsed, ruleId } = parse("AD-AUBANK-T", body);
    expect(ruleId).toBe("au-dr-inr-upi-v1");
    expect(parsed.amount).toBe(100);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.accountLast4).toBe("1234");
    expect(parsed.ref).toBe("512345678911");
    expect(parsed.merchant).toBe("ZOMATO");
    expect(parsed.occurredAt).not.toBeNull();
  });

  it("parses short-form Cr INR UPI", () => {
    const body = "Cr. INR 200.00 to A/c XX1234. Ref UPI/CR/512345678911/Netflix. Bal INR 5200.00";
    const { parsed, ruleId } = parse("AD-AUBANK-T", body);
    expect(ruleId).toBe("au-cr-inr-upi-v1");
    expect(parsed.amount).toBe(200);
    expect(parsed.type).toBe("CREDIT");
    expect(parsed.accountLast4).toBe("1234");
    expect(parsed.ref).toBe("512345678911");
    expect(parsed.merchant).toBe("NETFLIX");
  });

  it("parses card spend", () => {
    const body = "INR 1,200.00 spent at Amazon on 07-07-2026 on AU Bank Card XX1234.";
    const { parsed, ruleId } = parse("AD-AUBANK-T", body);
    expect(ruleId).toBe("au-card-spend-v1");
    expect(parsed.amount).toBe(1200);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.accountLast4).toBe("1234");
    expect(parsed.merchant).toBe("AMAZON");
    expect(parsed.occurredAt).not.toBeNull();
  });

  it("parses ATM withdrawal", () => {
    const body = "withdrawn INR 5,000.00 from A/c XX1234 through ATM on 07-07-2026";
    const { parsed, ruleId } = parse("AD-AUBANK-T", body);
    expect(ruleId).toBe("au-atm-withdrawal-v1");
    expect(parsed.amount).toBe(5000);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.accountLast4).toBe("1234");
    expect(parsed.merchant).toBe("ATM Withdrawal");
    expect(parsed.occurredAt).not.toBeNull();
  });
});

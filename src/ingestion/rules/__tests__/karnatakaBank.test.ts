/// <reference types="jest" />
import { parseMessage } from "@/ingestion/parser";
import { compileRule, type CompiledRule } from "@/ingestion/ruleEngine";
import { KARNATAKA_BANK_RULES } from "@/db/seedkarnatakaBank";

const rules: CompiledRule[] = KARNATAKA_BANK_RULES.flatMap((r) => {
  const c = compileRule(r);
  return c ? [c] : [];
});

const parse = (sender: string, body: string) => parseMessage(sender, body, rules);

describe("Karnataka Bank Parser", () => {
  const sender = "KBLBNK";

  it("parses an ACH transaction successfully", () => {
    const body =
      "Your Account x001234x has been DEBITED for Rs.6368/- on 07-07-2026. Info: ACHInwDr-LIC OF INDIA/07-07.";
    const { parsed, ruleId } = parse(sender, body);
    expect(ruleId).toBe("karnataka-ach-v1");
    expect(parsed.amount).toBe(6368);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.accountLast4).toBe("1234");
    expect(parsed.merchant).toBe("LIC OF INDIA");
    expect(parsed.occurredAt).not.toBeNull();
  });

  it("parses an LIC of India debit fallback successfully", () => {
    const body =
      "Your Account x001234x has been DEBITED for Rs.6368/- on 07-07-2026 for LIC of India payment.";
    const { parsed, ruleId } = parse(sender, body);
    expect(ruleId).toBe("karnataka-lic-india-v1");
    expect(parsed.amount).toBe(6368);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.accountLast4).toBe("1234");
    expect(parsed.merchant).toBe("LIC of India");
    expect(parsed.occurredAt).not.toBeNull();
  });

  it("parses a UPI Debit with payee successfully", () => {
    const body =
      "Your Account x001234x has been DEBITED for Rs.6368/- on 07-07-2026 to VPA merchant@ybl. UPI Ref no 441877242175";
    const { parsed, ruleId } = parse(sender, body);
    expect(ruleId).toBe("karnataka-debit-v1");
    expect(parsed.amount).toBe(6368);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.accountLast4).toBe("1234");
    expect(parsed.merchant).toBe("VPA MERCHANT@YBL");
    expect(parsed.ref).toBe("441877242175");
    expect(parsed.occurredAt).not.toBeNull();
  });

  it("parses a UPI Credit with payer successfully", () => {
    const body =
      "Your a/c XX1234 is credited by Rs.6600.00 from merchant@ybl on 07-07-2026. UPI Ref no 441877242175";
    const { parsed, ruleId } = parse(sender, body);
    expect(ruleId).toBe("karnataka-credit-v1");
    expect(parsed.amount).toBe(6600);
    expect(parsed.type).toBe("CREDIT");
    expect(parsed.accountLast4).toBe("1234");
    expect(parsed.merchant).toBe("MERCHANT@YBL");
    expect(parsed.ref).toBe("441877242175");
    expect(parsed.occurredAt).not.toBeNull();
  });

  it("parses a UPI fallback transaction successfully", () => {
    const body =
      "Your Account x001234x has been DEBITED for Rs.6368/- via UPI on 07-07-2026. UPI Ref no 441877242175";
    const { parsed, ruleId } = parse(sender, body);
    expect(ruleId).toBe("karnataka-upi-fallback-v1");
    expect(parsed.amount).toBe(6368);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.accountLast4).toBe("1234");
    expect(parsed.merchant).toBe("UPI Transaction");
    expect(parsed.ref).toBe("441877242175");
    expect(parsed.occurredAt).not.toBeNull();
  });

  it("parses a generic debit successfully", () => {
    const body = "Your Account x001234x has been DEBITED for Rs.6368/- on 07-07-2026.";
    const { parsed, ruleId } = parse(sender, body);
    expect(ruleId).toBe("karnataka-generic-debit-v1");
    expect(parsed.amount).toBe(6368);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.accountLast4).toBe("1234");
    expect(parsed.merchant).toBeNull();
    expect(parsed.occurredAt).not.toBeNull();
  });

  it("parses a generic credit successfully", () => {
    const body = "Your a/c XX1234 is credited by Rs.6600.00.";
    const { parsed, ruleId } = parse(sender, body);
    expect(ruleId).toBe("karnataka-generic-credit-v1");
    expect(parsed.amount).toBe(6600);
    expect(parsed.type).toBe("CREDIT");
    expect(parsed.accountLast4).toBe("1234");
    expect(parsed.merchant).toBeNull();
    expect(parsed.occurredAt).toBeNull();
  });
});

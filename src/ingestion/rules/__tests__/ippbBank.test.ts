/// <reference types="jest" />
import { compileRule, type CompiledRule } from "@/ingestion/ruleEngine";
import {
  IPPB_UPI_DEBIT_RULE,
  IPPB_UPI_DEBIT_FALLBACK_RULE,
  IPPB_UPI_CREDIT_RULE,
  IPPB_GENERAL_CREDIT_RULE,
} from "@/db/seedIppbBank";
import { parseMessage } from "@/ingestion/parser";

const rules: CompiledRule[] = [
  IPPB_UPI_DEBIT_RULE,
  IPPB_UPI_DEBIT_FALLBACK_RULE,
  IPPB_UPI_CREDIT_RULE,
  IPPB_GENERAL_CREDIT_RULE,
].flatMap((r) => {
  const c = compileRule(r);
  return c ? [c] : [];
});

const parse = (sender: string, body: string) => parseMessage(sender, body, rules);

describe("India Post Payments Bank (IPPB)", () => {
  it("parses a UPI debit with a merchant", () => {
    const body = "Dear Customer, A/c XX1234 debited Rs.500.00 for UPI to john@superyes Ref 560002638161";
    const { parsed, ruleId } = parse("AD-IPBMSG-S", body);
    expect(ruleId).toBe("ippb-upi-debit-v1");
    expect(parsed.amount).toBe(500);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.merchant).toBe("JOHN");
    expect(parsed.accountLast4).toBe("1234");
    expect(parsed.ref).toBe("560002638161");
  });

  it("parses a UPI debit with fallback UPI Payment merchant", () => {
    const body = "Dear Customer, A/c XX1234 debited Rs.500.00 for UPI Ref 560002638161";
    const { parsed, ruleId } = parse("AD-IPBMSG-S", body);
    expect(ruleId).toBe("ippb-upi-debit-fallback-v1");
    expect(parsed.amount).toBe(500);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.merchant).toBe("UPI Payment");
    expect(parsed.accountLast4).toBe("1234");
    expect(parsed.ref).toBe("560002638161");
  });

  it("parses a UPI credit message", () => {
    const body = "You have received a payment of Rs. 1000.00 in a/c XX1234 from JOHN DOE thru IPPB. Info: UPI/CREDIT/523498793035";
    const { parsed, ruleId } = parse("AD-IPBMSG-S", body);
    expect(ruleId).toBe("ippb-upi-credit-v1");
    expect(parsed.amount).toBe(1000);
    expect(parsed.type).toBe("CREDIT");
    expect(parsed.merchant).toBe("JOHN DOE");
    expect(parsed.accountLast4).toBe("1234");
    expect(parsed.ref).toBe("523498793035");
  });

  it("parses a general credit message", () => {
    const body = "A/c XX1234 credited with Rs.500.00. Info: UPI/CREDIT/523498793035";
    const { parsed, ruleId } = parse("AD-IPBMSG-S", body);
    expect(ruleId).toBe("ippb-general-credit-v1");
    expect(parsed.amount).toBe(500);
    expect(parsed.type).toBe("CREDIT");
    expect(parsed.merchant).toBe("UPI Credit");
    expect(parsed.accountLast4).toBe("1234");
    expect(parsed.ref).toBe("523498793035");
  });
});

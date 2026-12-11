/// <reference types="jest" />
import { compileRule, type CompiledRule } from "@/ingestion/ruleEngine";
import { parseMessage } from "@/ingestion/parser";
import {
  IDFCFIRST_AC_UPI_DEBIT_RULE,
  IDFCFIRST_AC_UPI_CREDIT_RULE,
  IDFCFIRST_AC_MERCHANT_DEBIT_RULE,
  IDFCFIRST_CARD_SPEND_RULE,
  IDFCFIRST_AC_DEBIT_FALLBACK_RULE,
  IDFCFIRST_AC_CREDIT_FALLBACK_RULE,
} from "../../../db/seedIdfcFirstBank";

const rules: CompiledRule[] = [
  IDFCFIRST_AC_UPI_DEBIT_RULE,
  IDFCFIRST_AC_UPI_CREDIT_RULE,
  IDFCFIRST_AC_MERCHANT_DEBIT_RULE,
  IDFCFIRST_CARD_SPEND_RULE,
  IDFCFIRST_AC_DEBIT_FALLBACK_RULE,
  IDFCFIRST_AC_CREDIT_FALLBACK_RULE,
].flatMap((r) => {
  const c = compileRule(r);
  return c ? [c] : [];
});

const parse = (sender: string, body: string) => parseMessage(sender, body, rules);

describe("IDFC First Bank Parser Rules", () => {
  it("parses account UPI debit with merchant", () => {
    const body = "Your A/C XX1234 is debited by INR 68.00 on 06/08/25 17:36. New Bal :INR 12345.00. UPI: 512345678901 to swiggy@okaxis";
    const { parsed, ruleId } = parse("AD-IDFCBK-S", body);
    expect(ruleId).toBe("idfcfirst-ac-upi-debit-v1");
    expect(parsed.amount).toBe(68);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.accountLast4).toBe("1234");
    expect(parsed.merchant).toBe("SWIGGY@OKAXIS");
    expect(parsed.ref).toBe("512345678901");
    expect(parsed.occurredAt).not.toBeNull();
  });

  it("parses account UPI debit without merchant", () => {
    const body = "Your A/C XX1234 is debited by INR 68.00 on 06/08/25 17:36. UPI: 512345678901";
    const { parsed, ruleId } = parse("AD-IDFCBK-S", body);
    expect(ruleId).toBe("idfcfirst-ac-upi-debit-v1");
    expect(parsed.amount).toBe(68);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.accountLast4).toBe("1234");
    expect(parsed.ref).toBe("512345678901");
    expect(parsed.occurredAt).not.toBeNull();
  });

  it("parses account UPI credit with merchant", () => {
    const body = "Your A/C XX1234 is credited by INR 500.00 on 06/08/25 17:36. New Bal :INR 12845.00. UPI: 512345678902 from friend@okaxis";
    const { parsed, ruleId } = parse("AD-IDFCBK-S", body);
    expect(ruleId).toBe("idfcfirst-ac-upi-credit-v1");
    expect(parsed.amount).toBe(500);
    expect(parsed.type).toBe("CREDIT");
    expect(parsed.accountLast4).toBe("1234");
    expect(parsed.merchant).toBe("FRIEND@OKAXIS");
    expect(parsed.ref).toBe("512345678902");
    expect(parsed.occurredAt).not.toBeNull();
  });

  it("parses account merchant debit", () => {
    const body = "Your A/C XX1234 is debited by Rs. 68.00 on 06/08/25 17:36. New Bal :Rs. 12345.00; REDBUS credited";
    const { parsed, ruleId } = parse("AD-IDFCBK-S", body);
    expect(ruleId).toBe("idfcfirst-ac-merchant-debit-v1");
    expect(parsed.amount).toBe(68);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.accountLast4).toBe("1234");
    expect(parsed.merchant).toBe("REDBUS");
    expect(parsed.occurredAt).not.toBeNull();
  });

  it("parses credit card spend in EUR", () => {
    const body = "Transaction Successful! EUR 500.00 spent on your IDFC FIRST Bank Credit Card ending 5678 at ZOMATO on 06-Aug-2025";
    const { parsed, ruleId } = parse("AD-IDFCBK-S", body);
    expect(ruleId).toBe("idfcfirst-card-spend-v1");
    expect(parsed.amount).toBe(500);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.accountLast4).toBe("5678");
    expect(parsed.merchant).toBe("ZOMATO");
    expect(parsed.occurredAt).not.toBeNull();
  });

  it("parses basic account debit fallback", () => {
    const body = "Your A/C XX1234 is debited by INR 68.00 on 06/08/25 17:36. New Bal :INR 12345.00";
    const { parsed, ruleId } = parse("AD-IDFCBK-S", body);
    expect(ruleId).toBe("idfcfirst-ac-debit-fallback-v1");
    expect(parsed.amount).toBe(68);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.accountLast4).toBe("1234");
    expect(parsed.occurredAt).not.toBeNull();
  });

  it("parses basic account credit fallback", () => {
    const body = "Your A/C XX1234 is credited by INR 500.00 on 06/08/25 17:36. New Bal :INR 12345.00";
    const { parsed, ruleId } = parse("AD-IDFCBK-S", body);
    expect(ruleId).toBe("idfcfirst-ac-credit-fallback-v1");
    expect(parsed.amount).toBe(500);
    expect(parsed.type).toBe("CREDIT");
    expect(parsed.accountLast4).toBe("1234");
    expect(parsed.occurredAt).not.toBeNull();
  });
});

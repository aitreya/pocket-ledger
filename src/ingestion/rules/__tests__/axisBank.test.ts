/// <reference types="jest" />
import { parseMessage } from "@/ingestion/parser";
import { compileRule, type CompiledRule } from "@/ingestion/ruleEngine";
import {
  AXIS_ATM_WITHDRAWAL_RULE,
  AXIS_CC_SPEND_RULE,
  AXIS_UPI_CREDIT_RULE,
  AXIS_UPI_DEBIT_RULE,
  AXIS_DEBIT_CARD_SPEND_RULE,
  AXIS_CC_SPEND_ALT_RULE,
  AXIS_GENERAL_CREDIT_RULE,
} from "@/db/seedAxisBank";

// Compile the Axis Bank seed rules the same way the app does at runtime.
const rules: CompiledRule[] = [
  AXIS_UPI_DEBIT_RULE,
  AXIS_UPI_CREDIT_RULE,
  AXIS_CC_SPEND_RULE,
  AXIS_ATM_WITHDRAWAL_RULE,
  AXIS_DEBIT_CARD_SPEND_RULE,
  AXIS_CC_SPEND_ALT_RULE,
  AXIS_GENERAL_CREDIT_RULE,
].flatMap((r) => {
  const c = compileRule(r);
  return c ? [c] : [];
});
const parse = (sender: string, body: string) => parseMessage(sender, body, rules);

describe("Axis Bank UPI debit", () => {
  const sender = "JX-AXISBK-S";

  it("parses a UPI debit to a merchant VPA", () => {
    const body =
      "INR 500.00 debited from A/c no. XX1234 on 05-10-25 to VPA merchant@ybl UPI/DR/307612345678/Merchant Name. Not you? Call 1800-419-5959";
    const { parsed, ruleId } = parse(sender, body);
    expect(ruleId).toBe("axis-upi-debit-v1");
    expect(parsed.amount).toBe(500);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.merchant).toBe("MERCHANT NAME");
    expect(parsed.accountLast4).toBe("1234");
    expect(parsed.ref).toBe("307612345678");
    expect(parsed.occurredAt).not.toBeNull();
  });

  it("parses a UPI debit to a person", () => {
    const body =
      "INR 250.50 debited from A/c no. XX9988 on 12-06-26 to VPA rahul.k@oksbi UPI/DR/307612349999/Rahul Kumar. Not you? Call 1800-419-5959";
    const { parsed, ruleId } = parse(sender, body);
    expect(ruleId).toBe("axis-upi-debit-v1");
    expect(parsed.amount).toBe(250.5);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.merchant).toBe("RAHUL KUMAR");
    expect(parsed.accountLast4).toBe("9988");
  });
});

describe("Axis Bank UPI credit", () => {
  const sender = "AD-AXISBANK-S";

  it("parses a UPI credit from a merchant", () => {
    const body =
      "INR 1500.00 credited to A/c no. XX5678 on 07-07-26 UPI/CR/307698765432/Jane Doe. Info - UPI Credit. Avl Bal INR 20,000.00";
    const { parsed, ruleId } = parse(sender, body);
    expect(ruleId).toBe("axis-upi-credit-v1");
    expect(parsed.amount).toBe(1500);
    expect(parsed.type).toBe("CREDIT");
    expect(parsed.merchant).toBe("JANE DOE");
    expect(parsed.accountLast4).toBe("5678");
    expect(parsed.ref).toBe("307698765432");
    expect(parsed.occurredAt).not.toBeNull();
  });

  it("parses a UPI credit with a comma amount", () => {
    const body =
      "INR 12,345.00 credited to A/c no. XX4455 on 01-07-26 UPI/CR/307611112222/Acme Traders. Info - UPI Credit. Avl Bal INR 55,000.00";
    const { parsed } = parse(sender, body);
    expect(parsed.amount).toBe(12345);
    expect(parsed.type).toBe("CREDIT");
    expect(parsed.merchant).toBe("ACME TRADERS");
  });
});

describe("Axis Bank credit card spend", () => {
  const sender = "VM-AXISBK-S";

  it("parses a multi-line card spend", () => {
    const body =
      "Spent INR 131.00\nAxis Bank Card no. XX0818\n05-10-25 09:43:27 IST\nSwiggy\nAvl Limit: INR 100000.00";
    const { parsed, ruleId } = parse(sender, body);
    expect(ruleId).toBe("axis-cc-spend-v1");
    expect(parsed.amount).toBe(131);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.merchant).toBe("SWIGGY");
    expect(parsed.accountLast4).toBe("0818");
    expect(parsed.occurredAt).not.toBeNull();
  });

  it("parses a multi-line card spend with a plain 'Card no.' line", () => {
    const body =
      "Spent INR 562.00\nCard no. XX7441\n01-09-25 12:04:18 IST\nAvenue Supermarts\nAvl Lmt: INR 45000.00";
    const { parsed, ruleId } = parse(sender, body);
    expect(ruleId).toBe("axis-cc-spend-v1");
    expect(parsed.amount).toBe(562);
    expect(parsed.merchant).toBe("AVENUE SUPERMARTS");
    expect(parsed.accountLast4).toBe("7441");
  });
});

describe("Axis Bank ATM withdrawal", () => {
  const sender = "AXISBK";

  it("parses an ATM cash withdrawal with a constant merchant", () => {
    const body =
      "INR 2000.00 debited from A/c no. XX4321 on 06-07-26 at AXIS BANK ATM MG Road. Avl Bal INR 5,000.00";
    const { parsed, ruleId } = parse(sender, body);
    expect(ruleId).toBe("axis-atm-withdrawal-v1");
    expect(parsed.amount).toBe(2000);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.merchant).toBe("ATM");
    expect(parsed.accountLast4).toBe("4321");
    expect(parsed.occurredAt).not.toBeNull();
  });
});

describe("Axis Bank debit card spend", () => {
  const sender = "AXISBK";

  it("parses a debit card POS spend with a 4-digit year", () => {
    const body =
      "INR 500.00 debited from A/c no. XX9876 on BURGRILL 04-12-2025 13:13:27 IST";
    const { parsed, ruleId } = parse(sender, body);
    expect(ruleId).toBe("axis-debit-card-spend-v1");
    expect(parsed.amount).toBe(500);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.merchant).toBe("BURGRILL");
    expect(parsed.accountLast4).toBe("9876");
    expect(parsed.occurredAt).not.toBeNull();
  });
});

describe("Axis Bank credit card spend Format 2", () => {
  const sender = "AXISBANK";

  it("parses a multi-line Spent format with amount on third line and 2-digit year", () => {
    const body =
      "Spent\nCard no. XX7441\nINR 562.00\n01-09-25 12:04:18\nAVENUE SUPERMARTS\nAvl Lmt: INR 45000.00";
    const { parsed, ruleId } = parse(sender, body);
    expect(ruleId).toBe("axis-cc-spend-alt-v1");
    expect(parsed.amount).toBe(562);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.merchant).toBe("AVENUE SUPERMARTS");
    expect(parsed.accountLast4).toBe("7441");
    expect(parsed.occurredAt).not.toBeNull();
  });
});

describe("Axis Bank general credit", () => {
  const sender = "AXISBK";

  it("parses a non-UPI salary deposit message", () => {
    const body =
      "INR 50,000.00 credited to A/c no. XX1234 on 30-06-26. Info - SALARY. Avl Bal INR 100,000.00";
    const { parsed, ruleId } = parse(sender, body);
    expect(ruleId).toBe("axis-general-credit-v1");
    expect(parsed.amount).toBe(50000);
    expect(parsed.type).toBe("CREDIT");
    expect(parsed.merchant).toBe("SALARY");
    expect(parsed.accountLast4).toBe("1234");
    expect(parsed.occurredAt).not.toBeNull();
  });
});

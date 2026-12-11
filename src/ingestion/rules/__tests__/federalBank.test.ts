/// <reference types="jest" />
import { parseMessage } from "@/ingestion/parser";
import { compileRule, type CompiledRule } from "@/ingestion/ruleEngine";
import {
  FEDERAL_BANK_RULES,
  FEDERAL_ATM_WITHDRAWAL_RULE,
  FEDERAL_CARD_SPEND_RULE,
  FEDERAL_IMPS_CREDIT_RULE,
  FEDERAL_UPI_CREDIT_RULE,
  FEDERAL_UPI_DEBIT_RULE,
} from "@/db/seedFederalBank";

// Compile the seed rules the same way the app does at runtime.
const rules: CompiledRule[] = FEDERAL_BANK_RULES.flatMap((r) => {
  const c = compileRule(r);
  return c ? [c] : [];
});
const parse = (sender: string, body: string) => parseMessage(sender, body, rules);

describe("Federal Bank rules compile", () => {
  it("compiles every seed rule", () => {
    for (const r of FEDERAL_BANK_RULES) {
      expect(compileRule(r)).not.toBeNull();
    }
  });
});

describe("Federal Bank UPI debit", () => {
  const sender = "AD-FEDBNK-S";

  it("parses a UPI debit to a VPA", () => {
    const { parsed, ruleId } = parse(
      sender,
      "Rs 34.51 debited via UPI on 08-05-2025 13:48:03 to VPA merchant@ybl from A/c XX1234.Ref No 401234567890.Small txns?Download FedMConnect App"
    );
    expect(ruleId).toBe(FEDERAL_UPI_DEBIT_RULE.id);
    expect(parsed.amount).toBe(34.51);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.accountLast4).toBe("1234");
    expect(parsed.ref).toBe("401234567890");
    expect(parsed.occurredAt).not.toBeNull();
  });

  it("parses a larger comma-formatted amount", () => {
    const { parsed, ruleId } = parse(
      "JM-FEDBNK-S",
      "Rs 1,250.00 debited via UPI on 06-07-2026 09:05:41 to VPA swiggy@icici from A/c XX5678.Ref No 412345678901.Small txns?Download FedMConnect App"
    );
    expect(ruleId).toBe(FEDERAL_UPI_DEBIT_RULE.id);
    expect(parsed.amount).toBe(1250);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.accountLast4).toBe("5678");
  });
});

describe("Federal Bank UPI credit", () => {
  it("parses a UPI credit from a VPA", () => {
    const { parsed, ruleId } = parse(
      "VM-FEDBNK-S",
      "Rs 500.00 credited to your A/c XX1234 via UPI on 07-07-2026 10:15:00 from VPA sender@ybl.Ref No 501234567891.Thank you for banking with us"
    );
    expect(ruleId).toBe(FEDERAL_UPI_CREDIT_RULE.id);
    expect(parsed.amount).toBe(500);
    expect(parsed.type).toBe("CREDIT");
    expect(parsed.accountLast4).toBe("1234");
    expect(parsed.ref).toBe("501234567891");
    expect(parsed.occurredAt).not.toBeNull();
  });
});

describe("Federal Bank card spend", () => {
  it("parses a credit-card spend at a merchant", () => {
    const { parsed, ruleId } = parse(
      "AX-FEDSCP-S",
      "INR 882.00 spent on your Federal Bank Credit Card XX9747 at AMAZON RETAIL on 07-07-2026.Avl limit INR 50,000.00"
    );
    expect(ruleId).toBe(FEDERAL_CARD_SPEND_RULE.id);
    expect(parsed.amount).toBe(882);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.merchant).toBe("AMAZON RETAIL");
    expect(parsed.accountLast4).toBe("9747");
    expect(parsed.occurredAt).not.toBeNull();
  });

  it("parses a debit-card spend", () => {
    const { parsed, ruleId } = parse(
      "AX-FEDSCP-S",
      "INR 199.00 spent on your Federal Bank Debit Card XX3456 at NETFLIX on 05-07-2026.Avl limit INR 1,00,000.00"
    );
    expect(ruleId).toBe(FEDERAL_CARD_SPEND_RULE.id);
    expect(parsed.amount).toBe(199);
    expect(parsed.merchant).toBe("NETFLIX");
    expect(parsed.accountLast4).toBe("3456");
  });
});

describe("Federal Bank ATM withdrawal", () => {
  it("parses a cash withdrawal", () => {
    const { parsed, ruleId } = parse(
      "JM-FEDBNK-S",
      "Rs 5000.00 withdrawn from A/c XX5678 through ATM on 07-07-2026 14:30:00.Avl Bal Rs 15,000.00"
    );
    expect(ruleId).toBe(FEDERAL_ATM_WITHDRAWAL_RULE.id);
    expect(parsed.amount).toBe(5000);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.merchant).toBe("Cash Withdrawal");
    expect(parsed.accountLast4).toBe("5678");
    expect(parsed.occurredAt).not.toBeNull();
  });
});

describe("Federal Bank IMPS credit", () => {
  it("parses an IMPS credit", () => {
    const { parsed, ruleId } = parse(
      "VK-FEDBNK-S",
      "Rs 10000.00 credited to your A/c XX1234 via IMPS on 07-07-2026 from ABC ENTERPRISES.Ref No 601234567890"
    );
    expect(ruleId).toBe(FEDERAL_IMPS_CREDIT_RULE.id);
    expect(parsed.amount).toBe(10000);
    expect(parsed.type).toBe("CREDIT");
    expect(parsed.merchant).toBe("IMPS Credit");
    expect(parsed.accountLast4).toBe("1234");
    expect(parsed.occurredAt).not.toBeNull();
  });
});

describe("Federal Bank sender variants", () => {
  it("matches FedFiB and legacy sender headers", () => {
    const body =
      "Rs 34.51 debited via UPI on 08-05-2025 13:48:03 to VPA merchant@ybl from A/c XX1234.Ref No 401234567890.Small txns?Download FedMConnect App";
    expect(parse("AD-FedFiB-T", body).ruleId).toBe(FEDERAL_UPI_DEBIT_RULE.id);
    expect(parse("AD-FEDBNK", body).ruleId).toBe(FEDERAL_UPI_DEBIT_RULE.id);
  });
});

describe("Federal Bank new rules", () => {
  it("parses a credit card spend using rupee symbol", () => {
    const { parsed, ruleId } = parse(
      "AX-FEDSCP-S",
      "₹ 882.00 spent on your Federal Bank Credit Card XX9747 at AMAZON RETAIL on 07-07-2026.Avl limit INR 50,000.00"
    );
    expect(ruleId).toBe("federal-card-spend-rupee-v1");
    expect(parsed.amount).toBe(882);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.merchant).toBe("AMAZON RETAIL");
    expect(parsed.accountLast4).toBe("9747");
    expect(parsed.occurredAt).not.toBeNull();
  });

  it("parses a Scapia credit card spend", () => {
    const { parsed, ruleId } = parse(
      "AX-FEDSCP-S",
      "₹ 882.00 spent at AMAZON RETAIL on your Federal Bank Credit Card XX9747 on 07-07-2026.Avl limit INR 50,000.00"
    );
    expect(ruleId).toBe("federal-card-spend-scapia-v1");
    expect(parsed.amount).toBe(882);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.merchant).toBe("AMAZON RETAIL");
    expect(parsed.accountLast4).toBe("9747");
    expect(parsed.occurredAt).not.toBeNull();
  });

  it("parses a UPI sent transaction", () => {
    const { parsed, ruleId } = parse(
      "AD-FEDBNK-S",
      "Rs 70.00 sent via UPI on 07-07-2026 10:15:00 to VPA merchant@ybl from A/c XX1234.Ref No 401234567890"
    );
    expect(ruleId).toBe("federal-upi-sent-v1");
    expect(parsed.amount).toBe(70);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.accountLast4).toBe("1234");
    expect(parsed.ref).toBe("401234567890");
    expect(parsed.occurredAt).not.toBeNull();
  });

  it("parses a received INR transaction", () => {
    const { parsed, ruleId } = parse(
      "AD-FEDBNK-S",
      "You've received INR 10,509.09 in your A/c XX1234. It was sent by JOHN DOE on 07-07-2026."
    );
    expect(ruleId).toBe("federal-received-inr-v1");
    expect(parsed.amount).toBe(10509.09);
    expect(parsed.type).toBe("CREDIT");
    expect(parsed.merchant).toBe("JOHN DOE");
    expect(parsed.accountLast4).toBe("1234");
    expect(parsed.occurredAt).not.toBeNull();
  });

  it("parses a received from A/c transaction", () => {
    const { parsed, ruleId } = parse(
      "AD-FEDBNK-S",
      "Tata Power has received Rs 1,500.00 from your A/c XX1234 on 07-07-2026. Ref No 12345678"
    );
    expect(ruleId).toBe("federal-received-from-ac-v1");
    expect(parsed.amount).toBe(1500);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.merchant).toBe("TATA POWER");
    expect(parsed.accountLast4).toBe("1234");
    expect(parsed.ref).toBe("12345678");
    expect(parsed.occurredAt).not.toBeNull();
  });

  it("parses an e-mandate payment on a card", () => {
    const { parsed, ruleId } = parse(
      "AX-FEDSCP-S",
      "Payment of Rs 1,500.00 for Netflix via e-mandate processed successfully on 07-07-2026 on Federal Bank Debit Card 1234"
    );
    expect(ruleId).toBe("federal-emandate-payment-v1");
    expect(parsed.amount).toBe(1500);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.merchant).toBe("NETFLIX");
    expect(parsed.accountLast4).toBe("1234");
    expect(parsed.occurredAt).not.toBeNull();
  });

  it("parses a general credit transaction", () => {
    const { parsed, ruleId } = parse(
      "AD-FEDBNK-S",
      "Rs 10,000.00 credited to your A/c XX1234 from JOHN DOE.Ref No 123456 on 07-07-2026"
    );
    expect(ruleId).toBe("federal-general-credit-v1");
    expect(parsed.amount).toBe(10000);
    expect(parsed.type).toBe("CREDIT");
    expect(parsed.merchant).toBe("JOHN DOE");
    expect(parsed.accountLast4).toBe("1234");
    expect(parsed.ref).toBe("123456");
    expect(parsed.occurredAt).not.toBeNull();
  });

  it("parses a general debit transaction", () => {
    const { parsed, ruleId } = parse(
      "AD-FEDBNK-S",
      "Rs 500.00 debited from A/c XX1234 to JOHN DOE.Ref No 123456 on 07-07-2026"
    );
    expect(ruleId).toBe("federal-general-debit-v1");
    expect(parsed.amount).toBe(500);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.merchant).toBe("JOHN DOE");
    expect(parsed.accountLast4).toBe("1234");
    expect(parsed.ref).toBe("123456");
    expect(parsed.occurredAt).not.toBeNull();
  });
});

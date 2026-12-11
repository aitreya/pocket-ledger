/// <reference types="jest" />
import { compileRule, type CompiledRule } from "@/ingestion/ruleEngine";
import { runCompiledRule } from "@/ingestion/ruleEngine";
import {
  KOTAK_CARD_SPEND_RULE,
  KOTAK_UPI_CREDIT_RULE,
  KOTAK_UPI_DEBIT_RULE,
  KOTAK_UPI_DEBIT_SHORT_RULE,
  KOTAK_DEBIT_CARD_SPEND_TXN_RULE,
  KOTAK_DEBIT_CARD_SPEND_RULE,
  KOTAK_ATM_WITHDRAWAL_RULE,
  KOTAK_IMPS_CREDIT_RULE,
} from "@/db/seedKotakBank";

function compile(rule: typeof KOTAK_UPI_DEBIT_RULE): CompiledRule {
  const c = compileRule(rule);
  if (!c) throw new Error(`failed to compile ${rule.id}`);
  return c;
}

describe("Kotak Bank UPI debit", () => {
  const rule = compile(KOTAK_UPI_DEBIT_RULE);
  const sender = "AX-KOTAKB-S";

  it("parses a debit to a merchant VPA", () => {
    const parsed = runCompiledRule(
      rule,
      sender,
      "Sent Rs.500.00 from Kotak Bank AC X1234 to swiggy@ybl on 01-07-26.UPI Ref 123456789012.Not you? Call 18002586161"
    );
    expect(parsed).not.toBeNull();
    expect(parsed!.amount).toBe(500);
    expect(parsed!.type).toBe("DEBIT");
    expect(parsed!.merchant).toBe("SWIGGY");
    expect(parsed!.accountLast4).toBe("1234");
    expect(parsed!.ref).toBe("123456789012");
    expect(parsed!.occurredAt).not.toBeNull();
  });

  it("parses a debit with a comma-formatted amount", () => {
    const parsed = runCompiledRule(
      rule,
      sender,
      "Sent Rs.1,250.50 from Kotak Bank AC XX9988 to rahul.k@okaxis on 15-06-26.UPI Ref 998877665544.Not you? Call 18002586161"
    );
    expect(parsed).not.toBeNull();
    expect(parsed!.amount).toBe(1250.5);
    expect(parsed!.type).toBe("DEBIT");
    expect(parsed!.merchant).toBe("RAHUL.K");
    expect(parsed!.accountLast4).toBe("9988");
    expect(parsed!.ref).toBe("998877665544");
  });
});

describe("Kotak Bank UPI credit", () => {
  const rule = compile(KOTAK_UPI_CREDIT_RULE);
  const sender = "AX-KOTAKB-S";

  it("parses a credit from a merchant VPA", () => {
    const parsed = runCompiledRule(
      rule,
      sender,
      "Received Rs.1,000.00 in your Kotak Bank AC X4321 from anita@okicici on 02-07-26.UPI Ref 987654321098.Your Kotak Bank account has been credited"
    );
    expect(parsed).not.toBeNull();
    expect(parsed!.amount).toBe(1000);
    expect(parsed!.type).toBe("CREDIT");
    expect(parsed!.merchant).toBe("ANITA");
    expect(parsed!.accountLast4).toBe("4321");
    expect(parsed!.ref).toBe("987654321098");
    expect(parsed!.occurredAt).not.toBeNull();
  });

  it("parses a credit from a phone-number VPA", () => {
    const parsed = runCompiledRule(
      rule,
      sender,
      "Received Rs.250.00 in your Kotak Bank AC X4321 from 9876543210@paytm on 03-07-26.UPI Ref 112233445566.Your Kotak Bank account has been credited"
    );
    expect(parsed).not.toBeNull();
    expect(parsed!.amount).toBe(250);
    expect(parsed!.type).toBe("CREDIT");
    expect(parsed!.merchant).toBe("9876543210");
    expect(parsed!.accountLast4).toBe("4321");
  });
});

describe("Kotak Bank credit-card spend", () => {
  const rule = compile(KOTAK_CARD_SPEND_RULE);
  const sender = "Kotak Mahindra Bank";

  it("parses a card spend with a two-digit day", () => {
    const parsed = runCompiledRule(
      rule,
      sender,
      "Spent Rs.2,500.00 on your Kotak Bank Credit Card XX5236 on 01-Jul-26 at AMAZON. Avl limit: INR 73,733.02"
    );
    expect(parsed).not.toBeNull();
    expect(parsed!.amount).toBe(2500);
    expect(parsed!.type).toBe("DEBIT");
    expect(parsed!.merchant).toBe("AMAZON");
    expect(parsed!.accountLast4).toBe("5236");
    expect(parsed!.occurredAt).not.toBeNull();
  });

  it("parses a card spend with a one-digit day and multi-word merchant", () => {
    const parsed = runCompiledRule(
      rule,
      sender,
      "Spent Rs.899.00 on your Kotak Bank Credit Card XX7788 on 5-Jul-26 at BIG BAZAAR. Avl limit: INR 40,000.00"
    );
    expect(parsed).not.toBeNull();
    expect(parsed!.amount).toBe(899);
    expect(parsed!.type).toBe("DEBIT");
    expect(parsed!.merchant).toBe("BIG BAZAAR");
    expect(parsed!.accountLast4).toBe("7788");
  });
});

describe("Kotak Bank UPI debit (short SMS)", () => {
  const rule = compile(KOTAK_UPI_DEBIT_SHORT_RULE);
  const sender = "AX-KOTAKB-S";

  it("parses a masked-account short-form debit", () => {
    const parsed = runCompiledRule(
      rule,
      sender,
      "Sent Rs.300.00 from XXXXXX9722 to rahul@ybl on 03-07-26.UPI ref no. 648604626824"
    );
    expect(parsed).not.toBeNull();
    expect(parsed!.amount).toBe(300);
    expect(parsed!.type).toBe("DEBIT");
    expect(parsed!.merchant).toBe("RAHUL");
    expect(parsed!.accountLast4).toBe("9722");
    expect(parsed!.ref).toBe("648604626824");
    expect(parsed!.occurredAt).not.toBeNull();
  });
});

describe("Kotak Bank debit-card spend (Txn)", () => {
  const rule = compile(KOTAK_DEBIT_CARD_SPEND_TXN_RULE);
  const sender = "AX-KOTAKB-S";

  it("parses a debit-card spend in Txn format with full timestamp", () => {
    const parsed = runCompiledRule(
      rule,
      sender,
      "Txn of Rs. 626 made on Kotak Debit card XX4493 on 02-07-2018 21:46:30 at AMAZON. Combined balance in A/c XX1580 is Rs 129.14"
    );
    expect(parsed).not.toBeNull();
    expect(parsed!.amount).toBe(626);
    expect(parsed!.type).toBe("DEBIT");
    expect(parsed!.merchant).toBe("AMAZON");
    expect(parsed!.accountLast4).toBe("4493");
    expect(parsed!.occurredAt).not.toBeNull();
  });
});

describe("Kotak Bank debit-card spend", () => {
  const rule = compile(KOTAK_DEBIT_CARD_SPEND_RULE);
  const sender = "AX-KOTAKB-S";

  it("parses a spent format debit-card transaction", () => {
    const parsed = runCompiledRule(
      rule,
      sender,
      "Rs. 2,500.00 spent on Kotak Debit Card XX5236 on 01-Jul-26 at FLIPKART. Avl Bal: INR 73,733.02"
    );
    expect(parsed).not.toBeNull();
    expect(parsed!.amount).toBe(2500);
    expect(parsed!.type).toBe("DEBIT");
    expect(parsed!.merchant).toBe("FLIPKART");
    expect(parsed!.accountLast4).toBe("5236");
    expect(parsed!.occurredAt).not.toBeNull();
  });
});

describe("Kotak Bank ATM withdrawal", () => {
  const rule = compile(KOTAK_ATM_WITHDRAWAL_RULE);
  const sender = "AX-KOTAKB-S";

  it("parses an ATM cash withdrawal", () => {
    const parsed = runCompiledRule(
      rule,
      sender,
      "Cash withdrawal of Rs.5,000.00 made on Kotak Debit Card XX1234 on 02-07-2026 at MUMBAI ATM. Avl bal is Rs.10,000.00."
    );
    expect(parsed).not.toBeNull();
    expect(parsed!.amount).toBe(5000);
    expect(parsed!.type).toBe("DEBIT");
    expect(parsed!.merchant).toBe("MUMBAI ATM");
    expect(parsed!.accountLast4).toBe("1234");
    expect(parsed!.occurredAt).not.toBeNull();
  });
});

describe("Kotak Bank IMPS credit", () => {
  const rule = compile(KOTAK_IMPS_CREDIT_RULE);
  const sender = "AX-KOTAKB-S";

  it("parses an IMPS credit linked to a mobile number", () => {
    const parsed = runCompiledRule(
      rule,
      sender,
      "Rs. 1,000.00 credited to Kotak Bank A/c XX1234 on 02-07-2026 linked to mobile xxxxx9876. Ref No 123456789012"
    );
    expect(parsed).not.toBeNull();
    expect(parsed!.amount).toBe(1000);
    expect(parsed!.type).toBe("CREDIT");
    expect(parsed!.merchant).toBe("XXXXX9876");
    expect(parsed!.accountLast4).toBe("1234");
    expect(parsed!.ref).toBe("123456789012");
    expect(parsed!.occurredAt).not.toBeNull();
  });
});

/// <reference types="jest" />
import { compileRule, runCompiledRule, type CompiledRule } from "@/ingestion/ruleEngine";
import {
  SBI_UPI_DEBIT_RULE,
  SBI_UPI_CREDIT_RULE,
  SBI_DEBIT_CARD_SPEND_RULE,
  SBI_CREDIT_CARD_SPEND_RULE,
  SBI_ATM_WITHDRAWAL_V1_RULE,
  SBI_ATM_WITHDRAWAL_V2_RULE,
  SBI_YONO_CASH_RULE,
  SBI_NEFT_IMPS_DEBIT_RULE,
  SBI_NEFT_IMPS_CREDIT_RULE,
  SBI_CREDIT_CARD_PAYMENT_RULE,
  SBI_UPI_PAID_TO_RULE,
  SBI_TXN_NUM_DEBIT_RULE,
  SBI_GENERAL_DEBIT_RULE,
  SBI_GENERAL_CREDIT_RULE,
} from "@/db/seedSbiBank";

const sender = "AX-SBIBK-S";

function compile(rule: typeof SBI_UPI_DEBIT_RULE): CompiledRule {
  const c = compileRule(rule);
  if (!c) throw new Error(`failed to compile ${rule.id}`);
  return c;
}

describe("SBI UPI debit", () => {
  const rule = compile(SBI_UPI_DEBIT_RULE);

  it("parses a transfer to a merchant", () => {
    const body =
      "Dear Customer, A/c X1234 debited by 500.00 on 07-07-26 trf to AMAZON SELLER Ref No 123456789012 -SBI";
    const parsed = runCompiledRule(rule, sender, body);
    expect(parsed).not.toBeNull();
    expect(parsed?.amount).toBe(500);
    expect(parsed?.type).toBe("DEBIT");
    expect(parsed?.merchant).toBe("AMAZON SELLER");
    expect(parsed?.accountLast4).toBe("1234");
    expect(parsed?.ref).toBe("123456789012");
    expect(parsed?.occurredAt).not.toBeNull();
  });

  it("parses a transfer to a person with a comma amount", () => {
    const body =
      "Dear Customer, A/c XX8765 debited by 1,250.50 on 15-06-26 trf to RAVI KUMAR Ref No 987654321098 -SBI";
    const parsed = runCompiledRule(rule, sender, body);
    expect(parsed).not.toBeNull();
    expect(parsed?.amount).toBe(1250.5);
    expect(parsed?.type).toBe("DEBIT");
    expect(parsed?.merchant).toBe("RAVI KUMAR");
    expect(parsed?.accountLast4).toBe("8765");
    expect(parsed?.ref).toBe("987654321098");
  });
});

describe("SBI UPI credit", () => {
  const rule = compile(SBI_UPI_CREDIT_RULE);

  it("parses a credit from a person", () => {
    const body =
      "Dear Customer, A/c X4321 credited by Rs.2000.00 on 03-07-26 transfer from JOHN DOE Ref No 555666777888 -SBI";
    const parsed = runCompiledRule(rule, sender, body);
    expect(parsed).not.toBeNull();
    expect(parsed?.amount).toBe(2000);
    expect(parsed?.type).toBe("CREDIT");
    expect(parsed?.merchant).toBe("JOHN DOE");
    expect(parsed?.accountLast4).toBe("4321");
    expect(parsed?.ref).toBe("555666777888");
    expect(parsed?.occurredAt).not.toBeNull();
  });

  it("parses a credit with a comma amount", () => {
    const body =
      "Dear Customer, A/c XX1111 credited by Rs.10,500.75 on 20-05-26 transfer from PRIYA SHARMA Ref No 111222333444 -SBI";
    const parsed = runCompiledRule(rule, sender, body);
    expect(parsed).not.toBeNull();
    expect(parsed?.amount).toBe(10500.75);
    expect(parsed?.type).toBe("CREDIT");
    expect(parsed?.merchant).toBe("PRIYA SHARMA");
    expect(parsed?.accountLast4).toBe("1111");
  });
});

describe("SBI debit-card spend", () => {
  const rule = compile(SBI_DEBIT_CARD_SPEND_RULE);

  it("parses a POS spend", () => {
    const body =
      "Dear Customer, Rs.500.00 spent by SBI Debit Card X1234 done at AMAZON on 07-07-26. Avl Bal Rs.10,000.00 -SBI";
    const parsed = runCompiledRule(rule, sender, body);
    expect(parsed).not.toBeNull();
    expect(parsed?.amount).toBe(500);
    expect(parsed?.type).toBe("DEBIT");
    expect(parsed?.merchant).toBe("AMAZON");
    expect(parsed?.accountLast4).toBe("1234");
    expect(parsed?.occurredAt).not.toBeNull();
  });

  it("parses a POS spend with a multi-word merchant", () => {
    const body =
      "Dear Customer, Rs.1,299.00 spent by SBI Debit Card XX9988 done at BIG BAZAAR RETAIL on 12-04-26. Avl Bal Rs.5,000.00 -SBI";
    const parsed = runCompiledRule(rule, sender, body);
    expect(parsed).not.toBeNull();
    expect(parsed?.amount).toBe(1299);
    expect(parsed?.type).toBe("DEBIT");
    expect(parsed?.merchant).toBe("BIG BAZAAR RETAIL");
    expect(parsed?.accountLast4).toBe("9988");
  });
});

describe("SBI credit-card spend", () => {
  const rule = compile(SBI_CREDIT_CARD_SPEND_RULE);

  it("parses a credit-card purchase", () => {
    const body =
      "Rs.500.00 spent on your SBI Credit Card ending 1234 at AMAZON on 07-07-26. Avl limit is Rs.50,000.00";
    const parsed = runCompiledRule(rule, sender, body);
    expect(parsed).not.toBeNull();
    expect(parsed?.amount).toBe(500);
    expect(parsed?.type).toBe("DEBIT");
    expect(parsed?.merchant).toBe("AMAZON");
    expect(parsed?.accountLast4).toBe("1234");
    expect(parsed?.occurredAt).not.toBeNull();
  });

  it("parses a credit-card purchase at a multi-word merchant", () => {
    const body =
      "Rs.3,450.50 spent on your SBI Credit Card ending 5678 at RELIANCE DIGITAL on 30-06-26. Avl limit is Rs.1,20,000.00";
    const parsed = runCompiledRule(rule, sender, body);
    expect(parsed).not.toBeNull();
    expect(parsed?.amount).toBe(3450.5);
    expect(parsed?.type).toBe("DEBIT");
    expect(parsed?.merchant).toBe("RELIANCE DIGITAL");
    expect(parsed?.accountLast4).toBe("5678");
  });
});

describe("SBI ATM withdrawal v1", () => {
  const rule = compile(SBI_ATM_WITHDRAWAL_V1_RULE);

  it("parses ATM withdrawal of specific amount at a location", () => {
    const body =
      "Dear Customer, ATM withdrawal of Rs.5,000.00 done on A/c X1234 at SBI ATM SECTOR 62 on 07-07-26. -SBI";
    const parsed = runCompiledRule(rule, sender, body);
    expect(parsed).not.toBeNull();
    expect(parsed?.amount).toBe(5000);
    expect(parsed?.type).toBe("DEBIT");
    expect(parsed?.merchant).toBe("SBI ATM SECTOR 62");
    expect(parsed?.accountLast4).toBe("1234");
    expect(parsed?.occurredAt).not.toBeNull();
  });
});

describe("SBI ATM withdrawal v2", () => {
  const rule = compile(SBI_ATM_WITHDRAWAL_V2_RULE);

  it("parses withdrawn amount through ATM", () => {
    const body =
      "Rs.10,000.00 withdrawn from A/c XX9999 through ATM at CONNAUGHT PLACE on 07-07-26. -SBI";
    const parsed = runCompiledRule(rule, sender, body);
    expect(parsed).not.toBeNull();
    expect(parsed?.amount).toBe(10000);
    expect(parsed?.type).toBe("DEBIT");
    expect(parsed?.merchant).toBe("CONNAUGHT PLACE");
    expect(parsed?.accountLast4).toBe("9999");
    expect(parsed?.occurredAt).not.toBeNull();
  });
});

describe("SBI Yono Cash withdrawal", () => {
  const rule = compile(SBI_YONO_CASH_RULE);

  it("parses Yono Cash withdrawal at an ATM", () => {
    const body =
      "Dear Customer, Yono Cash Rs 3,000.00 w/d@SBI ATM S1NW000093009 on 07-07-26. -SBI";
    const parsed = runCompiledRule(rule, sender, body);
    expect(parsed).not.toBeNull();
    expect(parsed?.amount).toBe(3000);
    expect(parsed?.type).toBe("DEBIT");
    expect(parsed?.merchant).toBe("W/D@SBI ATM S1NW000093009");
    expect(parsed?.occurredAt).not.toBeNull();
  });
});

describe("SBI NEFT/IMPS debit", () => {
  const rule = compile(SBI_NEFT_IMPS_DEBIT_RULE);

  it("parses NEFT debit", () => {
    const body =
      "Dear Customer, Rs.15,500.00 has been debited from A/c X54321 on 07-07-26 by NEFT:FLIPKART INTERNET Ref No 123456789012 -SBI";
    const parsed = runCompiledRule(rule, sender, body);
    expect(parsed).not.toBeNull();
    expect(parsed?.amount).toBe(15500);
    expect(parsed?.type).toBe("DEBIT");
    expect(parsed?.merchant).toBe("NEFT:FLIPKART INTERNET");
    expect(parsed?.accountLast4).toBe("4321");
    expect(parsed?.ref).toBe("123456789012");
  });
});

describe("SBI NEFT/IMPS credit", () => {
  const rule = compile(SBI_NEFT_IMPS_CREDIT_RULE);

  it("parses IMPS credit", () => {
    const body =
      "Dear Customer, Rs.25,000.00 credited to A/c X1111 on 07-07-26 by IMPS:TATA CONSULTANCY Ref No 987654321098 -SBI";
    const parsed = runCompiledRule(rule, sender, body);
    expect(parsed).not.toBeNull();
    expect(parsed?.amount).toBe(25000);
    expect(parsed?.type).toBe("CREDIT");
    expect(parsed?.merchant).toBe("IMPS:TATA CONSULTANCY");
    expect(parsed?.accountLast4).toBe("1111");
    expect(parsed?.ref).toBe("987654321098");
  });
});

describe("SBI Credit Card payment", () => {
  const rule = compile(SBI_CREDIT_CARD_PAYMENT_RULE);

  it("parses payment received towards credit card", () => {
    const body =
      "payment of Rs.5,432.10 received towards your SBI Credit Card ending 9876 on 07-07-26.";
    const parsed = runCompiledRule(rule, sender, body);
    expect(parsed).not.toBeNull();
    expect(parsed?.amount).toBe(5432.1);
    expect(parsed?.type).toBe("CREDIT");
    expect(parsed?.merchant).toBe("SBI CREDIT CARD PAYMENT");
    expect(parsed?.accountLast4).toBe("9876");
  });
});

describe("SBI UPI paid to", () => {
  const rule = compile(SBI_UPI_PAID_TO_RULE);

  it("parses UPI paid to a VPA", () => {
    const body =
      "Dear Customer, paid to grocery-store@upi Rs.450.00 from A/c X1234 on 07-07-26. -SBI";
    const parsed = runCompiledRule(rule, sender, body);
    expect(parsed).not.toBeNull();
    expect(parsed?.amount).toBe(450);
    expect(parsed?.type).toBe("DEBIT");
    expect(parsed?.merchant).toBe("GROCERY-STORE");
    expect(parsed?.accountLast4).toBe("1234");
  });
});

describe("SBI transaction number debit", () => {
  const rule = compile(SBI_TXN_NUM_DEBIT_RULE);

  it("parses transaction with transaction number details", () => {
    const body =
      "Dear Customer, A/c X1234 debited on 07-07-26. transaction number 123456 for Rs.383.00 done at AMAZON SELLER. -SBI";
    const parsed = runCompiledRule(rule, sender, body);
    expect(parsed).not.toBeNull();
    expect(parsed?.amount).toBe(383);
    expect(parsed?.type).toBe("DEBIT");
    expect(parsed?.merchant).toBe("AMAZON SELLER");
    expect(parsed?.accountLast4).toBe("1234");
    expect(parsed?.ref).toBe("123456");
  });
});

describe("SBI general debit", () => {
  const rule = compile(SBI_GENERAL_DEBIT_RULE);

  it("parses general debit without merchant", () => {
    const body =
      "Dear Customer, Rs.200.00 debited from A/c X1234 on 07-07-26. Avl Bal Rs.9,800.00 -SBI";
    const parsed = runCompiledRule(rule, sender, body);
    expect(parsed).not.toBeNull();
    expect(parsed?.amount).toBe(200);
    expect(parsed?.type).toBe("DEBIT");
    expect(parsed?.accountLast4).toBe("1234");
  });
});

describe("SBI general credit", () => {
  const rule = compile(SBI_GENERAL_CREDIT_RULE);

  it("parses general credit without merchant", () => {
    const body =
      "Dear Customer, Rs.1,500.00 credited to A/c X1234 on 07-07-26. Avl Bal Rs.11,300.00 -SBI";
    const parsed = runCompiledRule(rule, sender, body);
    expect(parsed).not.toBeNull();
    expect(parsed?.amount).toBe(1500);
    expect(parsed?.type).toBe("CREDIT");
    expect(parsed?.accountLast4).toBe("1234");
  });
});

describe("SBI RCS Unicode styling", () => {
  const rule = compile(SBI_UPI_DEBIT_RULE);

  it("still parses when digits/letters arrive as styled Unicode (RCS rendering)", () => {
    // Mathematical Sans-Serif Bold digits/letters — how some RCS clients render
    // emphasized text — decompose back to plain ASCII via NFKD normalization.
    const body =
      "Dear Customer, A/c X1234 debited by \u{1D7F1}\u{1D7EC}\u{1D7EC}.\u{1D7EC}\u{1D7EC} on 07-07-26 trf to \u{1D5EE}\u{1D5EF}\u{1D5F0}\u{1D5FD}\u{1D5F8}\u{1D5F9} Ref No 123456789012 -SBI";
    const parsed = runCompiledRule(rule, sender, body);
    expect(parsed).not.toBeNull();
    expect(parsed?.amount).toBe(500);
    expect(parsed?.type).toBe("DEBIT");
    expect(parsed?.accountLast4).toBe("1234");
  });
});

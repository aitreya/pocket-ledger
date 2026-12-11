/// <reference types="jest" />
import { compileRule, runCompiledRule, type CompiledRule } from "@/ingestion/ruleEngine";
import {
  PNB_UPI_DEBIT_RULE,
  PNB_UPI_CREDIT_V1_RULE,
  PNB_UPI_CREDIT_V2_RULE,
  PNB_CARD_SPEND_V1_RULE,
  PNB_CARD_SPEND_V2_RULE,
  PNB_ATM_WITHDRAWAL_RULE,
  PNB_IMPS_DEBIT_RULE,
  PNB_NEFT_DEBIT_RULE,
  PNB_AUTOPAY_DEBIT_RULE,
  PNB_UPI_DEBIT_REF_ID_RULE,
  PNB_UPI_CREDIT_V1_REF_ID_RULE,
  PNB_UPI_CREDIT_V2_REF_ID_RULE,
  PNB_IMPS_DEBIT_V2_RULE,
  PNB_NEFT_DEBIT_V2_RULE,
  PNB_IMPS_CREDIT_RULE,
  PNB_IMPS_CREDIT_V2_RULE,
  PNB_NEFT_CREDIT_RULE,
  PNB_NEFT_CREDIT_V2_RULE,
  PNB_UPI_MANDATE_DEBIT_RULE,
} from "@/db/seedPnbBank";

const sender = "AD-PNBBNK-S";

describe("PNB UPI Debit", () => {
  const rule = compileRule(PNB_UPI_DEBIT_RULE) as CompiledRule;

  it("parses debited UPI message with by UPI", () => {
    const body = "Dear Customer, A/c no. XX3456 debited Rs 1500.00 on 07-07-26 by UPI: 512345678913. Avl Bal Rs. 5000";
    const parsed = runCompiledRule(rule, sender, body);
    expect(parsed).not.toBeNull();
    expect(parsed!.amount).toBe(1500);
    expect(parsed!.type).toBe("DEBIT");
    expect(parsed!.merchant).toBe("UPI Transaction");
    expect(parsed!.accountLast4).toBe("3456");
    expect(parsed!.ref).toBe("512345678913");
    expect(parsed!.occurredAt).not.toBeNull();
  });

  it("parses debited for UPI message with trf to UPI", () => {
    const body = "A/c no. XX7890 is debited for INR 450 on 08-07-2026 trf to UPI: 123456789012.";
    const parsed = runCompiledRule(rule, sender, body);
    expect(parsed).not.toBeNull();
    expect(parsed!.amount).toBe(450);
    expect(parsed!.type).toBe("DEBIT");
    expect(parsed!.merchant).toBe("UPI Transaction");
    expect(parsed!.accountLast4).toBe("7890");
    expect(parsed!.ref).toBe("123456789012");
    expect(parsed!.occurredAt).not.toBeNull();
  });
});

describe("PNB UPI Credit V1", () => {
  const rule = compileRule(PNB_UPI_CREDIT_V1_RULE) as CompiledRule;

  it("parses credited UPI message", () => {
    const body = "A/c no. XX1234 credited with Rs 500.00 on 07-07-26 by UPI: 512345678913";
    const parsed = runCompiledRule(rule, sender, body);
    expect(parsed).not.toBeNull();
    expect(parsed!.amount).toBe(500);
    expect(parsed!.type).toBe("CREDIT");
    expect(parsed!.merchant).toBe("UPI Transaction");
    expect(parsed!.accountLast4).toBe("1234");
    expect(parsed!.ref).toBe("512345678913");
    expect(parsed!.occurredAt).not.toBeNull();
  });
});

describe("PNB UPI Credit V2", () => {
  const rule = compileRule(PNB_UPI_CREDIT_V2_RULE) as CompiledRule;

  it("parses credited message with amount leading", () => {
    const body = "Rs 2500 has been credited to A/c no. XX5678 on 08-07-2026 from UPI: 987654321098";
    const parsed = runCompiledRule(rule, sender, body);
    expect(parsed).not.toBeNull();
    expect(parsed!.amount).toBe(2500);
    expect(parsed!.type).toBe("CREDIT");
    expect(parsed!.merchant).toBe("UPI Transaction");
    expect(parsed!.accountLast4).toBe("5678");
    expect(parsed!.ref).toBe("987654321098");
    expect(parsed!.occurredAt).not.toBeNull();
  });
});

describe("PNB Card Spend V1", () => {
  const rule = compileRule(PNB_CARD_SPEND_V1_RULE) as CompiledRule;

  it("parses debited thru card message", () => {
    const body = "A/c no. XX1234 debited Rs 250.00 on 07-07-26 thru card XX9239";
    const parsed = runCompiledRule(rule, sender, body);
    expect(parsed).not.toBeNull();
    expect(parsed!.amount).toBe(250);
    expect(parsed!.type).toBe("DEBIT");
    expect(parsed!.merchant).toBe("CARD XX9239");
    expect(parsed!.accountLast4).toBe("1234");
    expect(parsed!.occurredAt).not.toBeNull();
  });
});

describe("PNB Card Spend V2", () => {
  const rule = compileRule(PNB_CARD_SPEND_V2_RULE) as CompiledRule;

  it("parses spent on card at merchant message", () => {
    const body = "Rs. 999.00 spent on PNB Debit Card XX8888 at AMAZON on 08-07-2026. Avl Bal Rs. 15000";
    const parsed = runCompiledRule(rule, sender, body);
    expect(parsed).not.toBeNull();
    expect(parsed!.amount).toBe(999);
    expect(parsed!.type).toBe("DEBIT");
    expect(parsed!.merchant).toBe("AMAZON");
    expect(parsed!.accountLast4).toBe("8888");
    expect(parsed!.occurredAt).not.toBeNull();
  });
});

describe("PNB ATM Withdrawal", () => {
  const rule = compileRule(PNB_ATM_WITHDRAWAL_RULE) as CompiledRule;

  it("parses withdrawn from PNB ATM message", () => {
    const body = "Rs 5000.00 withdrawn from A/c XX5678 through PNB ATM on 07-07-26. Avl Bal Rs 15000.00";
    const parsed = runCompiledRule(rule, sender, body);
    expect(parsed).not.toBeNull();
    expect(parsed!.amount).toBe(5000);
    expect(parsed!.type).toBe("DEBIT");
    expect(parsed!.merchant).toBe("PNB ATM Withdrawal");
    expect(parsed!.accountLast4).toBe("5678");
    expect(parsed!.occurredAt).not.toBeNull();
  });
});

describe("PNB IMPS Debit", () => {
  const rule = compileRule(PNB_IMPS_DEBIT_RULE) as CompiledRule;

  it("parses debited by IMPS message", () => {
    const body = "A/c no. XX1234 debited Rs 10000.00 on 07-07-26 by IMPS Ref no 606701245043";
    const parsed = runCompiledRule(rule, sender, body);
    expect(parsed).not.toBeNull();
    expect(parsed!.amount).toBe(10000);
    expect(parsed!.type).toBe("DEBIT");
    expect(parsed!.merchant).toBe("IMPS Transfer");
    expect(parsed!.accountLast4).toBe("1234");
    expect(parsed!.ref).toBe("606701245043");
    expect(parsed!.occurredAt).not.toBeNull();
  });
});

describe("PNB NEFT Debit", () => {
  const rule = compileRule(PNB_NEFT_DEBIT_RULE) as CompiledRule;

  it("parses debited by NEFT message", () => {
    const body = "A/c no. XX1234 debited Rs 3500.00 on 07-07-26 by NEFT Ref No. N12345";
    const parsed = runCompiledRule(rule, sender, body);
    expect(parsed).not.toBeNull();
    expect(parsed!.amount).toBe(3500);
    expect(parsed!.type).toBe("DEBIT");
    expect(parsed!.merchant).toBe("NEFT Transfer");
    expect(parsed!.accountLast4).toBe("1234");
    expect(parsed!.ref).toBe("N12345");
    expect(parsed!.occurredAt).not.toBeNull();
  });
});

describe("PNB Auto-Pay Debit", () => {
  const rule = compileRule(PNB_AUTOPAY_DEBIT_RULE) as CompiledRule;

  it("parses auto-pay activated debit message", () => {
    const body = "auto pay facility activated from Google Clouds. An initial amount of Rs. 150.00 has been debited from A/c XX1234 on 07-07-26";
    const parsed = runCompiledRule(rule, sender, body);
    expect(parsed).not.toBeNull();
    expect(parsed!.amount).toBe(150);
    expect(parsed!.type).toBe("DEBIT");
    expect(parsed!.merchant).toBe("GOOGLE CLOUDS");
    expect(parsed!.accountLast4).toBe("1234");
    expect(parsed!.occurredAt).not.toBeNull();
  });
});

describe("PNB UPI Debit with Ref ID", () => {
  const rule = compileRule(PNB_UPI_DEBIT_REF_ID_RULE) as CompiledRule;

  it("parses UPI debit with Ref ID format", () => {
    const body = "Dear Customer, A/c no. XX3456 debited Rs 1500.00 on 07-07-26 by UPI Ref ID 512345678913. Avl Bal Rs. 5000";
    const parsed = runCompiledRule(rule, sender, body);
    expect(parsed).not.toBeNull();
    expect(parsed!.amount).toBe(1500);
    expect(parsed!.type).toBe("DEBIT");
    expect(parsed!.merchant).toBe("UPI Transaction");
    expect(parsed!.accountLast4).toBe("3456");
    expect(parsed!.ref).toBe("512345678913");
  });
});

describe("PNB UPI Credit V1 with Ref ID", () => {
  const rule = compileRule(PNB_UPI_CREDIT_V1_REF_ID_RULE) as CompiledRule;

  it("parses UPI credit with Ref ID format", () => {
    const body = "A/c no. XX1234 credited with Rs 500.00 on 07-07-26 by UPI Ref ID: 512345678913";
    const parsed = runCompiledRule(rule, sender, body);
    expect(parsed).not.toBeNull();
    expect(parsed!.amount).toBe(500);
    expect(parsed!.type).toBe("CREDIT");
    expect(parsed!.merchant).toBe("UPI Transaction");
    expect(parsed!.accountLast4).toBe("1234");
    expect(parsed!.ref).toBe("512345678913");
  });
});

describe("PNB UPI Credit V2 with Ref ID", () => {
  const rule = compileRule(PNB_UPI_CREDIT_V2_REF_ID_RULE) as CompiledRule;

  it("parses UPI credit with amount leading and Ref ID", () => {
    const body = "Rs 2500 has been credited to A/c no. XX5678 on 08-07-2026 from UPI Ref ID: 987654321098";
    const parsed = runCompiledRule(rule, sender, body);
    expect(parsed).not.toBeNull();
    expect(parsed!.amount).toBe(2500);
    expect(parsed!.type).toBe("CREDIT");
    expect(parsed!.merchant).toBe("UPI Transaction");
    expect(parsed!.accountLast4).toBe("5678");
    expect(parsed!.ref).toBe("987654321098");
  });
});

describe("PNB IMPS Debit V2 (flexible ref)", () => {
  const rule = compileRule(PNB_IMPS_DEBIT_V2_RULE) as CompiledRule;

  it("parses IMPS debit with generic fallback ref format", () => {
    const body = "A/c no. XX1234 debited Rs 10000.00 on 07-07-26 by IMPS 606701245043";
    const parsed = runCompiledRule(rule, sender, body);
    expect(parsed).not.toBeNull();
    expect(parsed!.amount).toBe(10000);
    expect(parsed!.type).toBe("DEBIT");
    expect(parsed!.merchant).toBe("IMPS Transfer");
    expect(parsed!.accountLast4).toBe("1234");
    expect(parsed!.ref).toBe("606701245043");
  });
});

describe("PNB NEFT Debit V2 (flexible ref)", () => {
  const rule = compileRule(PNB_NEFT_DEBIT_V2_RULE) as CompiledRule;

  it("parses NEFT debit with flexible ref format", () => {
    const body = "A/c no. XX1234 debited Rs 3500.00 on 07-07-26 by NEFT N12345";
    const parsed = runCompiledRule(rule, sender, body);
    expect(parsed).not.toBeNull();
    expect(parsed!.amount).toBe(3500);
    expect(parsed!.type).toBe("DEBIT");
    expect(parsed!.merchant).toBe("NEFT Transfer");
    expect(parsed!.accountLast4).toBe("1234");
    expect(parsed!.ref).toBe("N12345");
  });
});

describe("PNB IMPS Credit V1", () => {
  const rule = compileRule(PNB_IMPS_CREDIT_RULE) as CompiledRule;

  it("parses IMPS credit message", () => {
    const body = "A/c no. XX1234 credited with Rs 5000.00 on 07-07-26 by IMPS 606701245043";
    const parsed = runCompiledRule(rule, sender, body);
    expect(parsed).not.toBeNull();
    expect(parsed!.amount).toBe(5000);
    expect(parsed!.type).toBe("CREDIT");
    expect(parsed!.merchant).toBe("IMPS Transfer");
    expect(parsed!.accountLast4).toBe("1234");
    expect(parsed!.ref).toBe("606701245043");
  });
});

describe("PNB IMPS Credit V2 (amount leading)", () => {
  const rule = compileRule(PNB_IMPS_CREDIT_V2_RULE) as CompiledRule;

  it("parses IMPS credit message with amount leading", () => {
    const body = "Rs 5000.00 credited to A/c no. XX1234 on 07-07-26 by IMPS 606701245043";
    const parsed = runCompiledRule(rule, sender, body);
    expect(parsed).not.toBeNull();
    expect(parsed!.amount).toBe(5000);
    expect(parsed!.type).toBe("CREDIT");
    expect(parsed!.merchant).toBe("IMPS Transfer");
    expect(parsed!.accountLast4).toBe("1234");
    expect(parsed!.ref).toBe("606701245043");
  });
});

describe("PNB NEFT Credit V1", () => {
  const rule = compileRule(PNB_NEFT_CREDIT_RULE) as CompiledRule;

  it("parses NEFT credit message", () => {
    const body = "A/c no. XX1234 credited with Rs 3500.00 on 07-07-26 by NEFT Ref No. N12345";
    const parsed = runCompiledRule(rule, sender, body);
    expect(parsed).not.toBeNull();
    expect(parsed!.amount).toBe(3500);
    expect(parsed!.type).toBe("CREDIT");
    expect(parsed!.merchant).toBe("NEFT Transfer");
    expect(parsed!.accountLast4).toBe("1234");
    expect(parsed!.ref).toBe("N12345");
  });
});

describe("PNB NEFT Credit V2 (amount leading)", () => {
  const rule = compileRule(PNB_NEFT_CREDIT_V2_RULE) as CompiledRule;

  it("parses NEFT credit message with amount leading", () => {
    const body = "Rs 3500.00 credited to A/c no. XX1234 on 07-07-26 by NEFT Ref N12345";
    const parsed = runCompiledRule(rule, sender, body);
    expect(parsed).not.toBeNull();
    expect(parsed!.amount).toBe(3500);
    expect(parsed!.type).toBe("CREDIT");
    expect(parsed!.merchant).toBe("NEFT Transfer");
    expect(parsed!.accountLast4).toBe("1234");
    expect(parsed!.ref).toBe("N12345");
  });
});

describe("PNB UPI Mandate Debit", () => {
  const rule = compileRule(PNB_UPI_MANDATE_DEBIT_RULE) as CompiledRule;

  it("parses UPI Mandate debit message", () => {
    const body = "A/c XX1234 debited for Rs 100.00 on 07-07-26 thru UPI-Mandate towards NETFLIX for Rs 100.00";
    const parsed = runCompiledRule(rule, sender, body);
    expect(parsed).not.toBeNull();
    expect(parsed!.amount).toBe(100);
    expect(parsed!.type).toBe("DEBIT");
    expect(parsed!.merchant).toBe("NETFLIX");
    expect(parsed!.accountLast4).toBe("1234");
    expect(parsed!.occurredAt).not.toBeNull();
  });
});

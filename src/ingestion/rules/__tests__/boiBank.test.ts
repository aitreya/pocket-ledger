/// <reference types="jest" />
import { parseMessage } from "@/ingestion/parser";
import { compileRule, type CompiledRule } from "@/ingestion/ruleEngine";
import {
  BOI_BANK_RULES,
  BOI_ATM_WITHDRAWAL_RULE,
  BOI_CASH_DEPOSIT_RULE,
  BOI_NEFT_CREDIT_RULE,
  BOI_UPI_CREDIT_RULE,
  BOI_UPI_DEBIT_RULE,
  BOI_UPI_MANDATE_PLATFORM_DEBIT_RULE,
  BOI_UPI_MANDATE_DEBIT_RULE,
  BOI_GENERIC_DEBIT_RULE,
  BOI_GENERIC_CREDIT_RULE,
} from "@/db/seedBoiBank";

// Compile the seed rules the same way the app does at runtime.
const rules: CompiledRule[] = BOI_BANK_RULES.flatMap((r) => {
  const c = compileRule(r);
  return c ? [c] : [];
});
const parse = (sender: string, body: string) => parseMessage(sender, body, rules);

describe("Bank of India rules compile", () => {
  it("compiles every seed rule", () => {
    for (const r of BOI_BANK_RULES) {
      expect(compileRule(r)).not.toBeNull();
    }
  });
});

describe("Bank of India UPI debit", () => {
  const sender = "AD-BOIIND-S";

  it("parses a UPI debit with Rs prefix", () => {
    const { parsed, ruleId } = parse(
      sender,
      "Rs.200.00 debited A/cXX5468 and credited to SAI MISAL via UPI Ref No 315439383341 on 23Aug25. Call 18001031906, if not done by you. -BOI"
    );
    expect(ruleId).toBe(BOI_UPI_DEBIT_RULE.id);
    expect(parsed.amount).toBe(200);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.accountLast4).toBe("5468");
    expect(parsed.ref).toBe("315439383341");
    expect(parsed.merchant).toBe("SAI MISAL");
    expect(parsed.occurredAt).not.toBeNull();
  });

  it("parses a UPI debit with INR prefix and space", () => {
    const { parsed, ruleId } = parse(
      sender,
      "INR 1,250.00 debited A/c XX5468 and credited to AMAZON via UPI Ref No 315439383342 on 23Aug25."
    );
    expect(ruleId).toBe(BOI_UPI_DEBIT_RULE.id);
    expect(parsed.amount).toBe(1250);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.accountLast4).toBe("5468");
    expect(parsed.ref).toBe("315439383342");
    expect(parsed.merchant).toBe("AMAZON");
  });
});

describe("Bank of India UPI credit", () => {
  const sender = "AD-BOIIND-S";

  it("parses a UPI credit", () => {
    const { parsed, ruleId } = parse(
      sender,
      "Rs.500.00 credited A/cXX5468 and debited from SAI MISAL via UPI Ref No 315439383341 on 23Aug25."
    );
    expect(ruleId).toBe(BOI_UPI_CREDIT_RULE.id);
    expect(parsed.amount).toBe(500);
    expect(parsed.type).toBe("CREDIT");
    expect(parsed.accountLast4).toBe("5468");
    expect(parsed.ref).toBe("315439383341");
    expect(parsed.merchant).toBe("SAI MISAL");
    expect(parsed.occurredAt).not.toBeNull();
  });
});

describe("Bank of India ATM withdrawal", () => {
  const sender = "AD-BOIBNK-S";

  it("parses a cash withdrawal with location and ref", () => {
    const { parsed, ruleId } = parse(
      sender,
      "withdrawn Rs.10,000.00 from A/cXX5468 through ATM at MUMBAI on 23Aug25. Ref No 123456."
    );
    expect(ruleId).toBe(BOI_ATM_WITHDRAWAL_RULE.id);
    expect(parsed.amount).toBe(10000);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.accountLast4).toBe("5468");
    expect(parsed.ref).toBe("123456");
    expect(parsed.merchant).toBe("ATM AT MUMBAI");
    expect(parsed.occurredAt).not.toBeNull();
  });

  it("parses a cash withdrawal without location", () => {
    const { parsed, ruleId } = parse(
      sender,
      "withdrawn Rs 5000 from A/c XX1234 via ATM on 23Aug25."
    );
    expect(ruleId).toBe(BOI_ATM_WITHDRAWAL_RULE.id);
    expect(parsed.amount).toBe(5000);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.accountLast4).toBe("1234");
    expect(parsed.merchant).toBe("ATM");
  });
});

describe("Bank of India NEFT credit", () => {
  const sender = "AD-BOI-S";

  it("parses an NEFT inward transaction", () => {
    const { parsed, ruleId } = parse(
      sender,
      "Rs.10,000.00 credited A/cXX5468 By NEFTINWARD N123456/ABC ENTERPRISES on 23Aug25."
    );
    expect(ruleId).toBe(BOI_NEFT_CREDIT_RULE.id);
    expect(parsed.amount).toBe(10000);
    expect(parsed.type).toBe("CREDIT");
    expect(parsed.accountLast4).toBe("5468");
    expect(parsed.ref).toBe("N123456");
    expect(parsed.merchant).toBe("ABC ENTERPRISES");
    expect(parsed.occurredAt).not.toBeNull();
  });
});

describe("Bank of India cash deposit", () => {
  const sender = "AD-BOI-S";

  it("parses a cash deposit via Cash Acceptor Machine", () => {
    const { parsed, ruleId } = parse(
      sender,
      "Rs.5,000.00 deposited in your account XX1234 via Cash Acceptor Machine on 23Aug25."
    );
    expect(ruleId).toBe(BOI_CASH_DEPOSIT_RULE.id);
    expect(parsed.amount).toBe(5000);
    expect(parsed.type).toBe("CREDIT");
    expect(parsed.accountLast4).toBe("1234");
    expect(parsed.merchant).toBe("CASH ACCEPTOR MACHINE");
    expect(parsed.occurredAt).not.toBeNull();
  });

  it("parses a cash deposit without machine name", () => {
    const { parsed, ruleId } = parse(
      sender,
      "Rs.3,000.00 cash deposited in your account XX1234 on 23Aug25."
    );
    expect(ruleId).toBe(BOI_CASH_DEPOSIT_RULE.id);
    expect(parsed.amount).toBe(3000);
    expect(parsed.type).toBe("CREDIT");
    expect(parsed.accountLast4).toBe("1234");
    expect(parsed.merchant).toBe("Cash Deposit");
  });
});

describe("Bank of India sender variants", () => {
  it("matches boi senders using the glob pattern", () => {
    const body = "Rs.200.00 debited A/cXX5468 and credited to SAI MISAL via UPI Ref No 315439383341 on 23Aug25.";
    expect(parse("JD-BOIIND", body).ruleId).toBe(BOI_UPI_DEBIT_RULE.id);
    expect(parse("BK-BOIIND-T", body).ruleId).toBe(BOI_UPI_DEBIT_RULE.id);
    expect(parse("XX-BOIBNK-S", body).ruleId).toBe(BOI_UPI_DEBIT_RULE.id);
    expect(parse("XX-BOI-S", body).ruleId).toBe(BOI_UPI_DEBIT_RULE.id);
  });
});

describe("Bank of India UPI mandate debit via platform", () => {
  const sender = "AD-BOIIND-S";

  it("parses a UPI mandate debit via GROWW platform", () => {
    const { parsed, ruleId } = parse(
      sender,
      "Rs.1,000.00 debited A/cXX1234 towards ICCL - Mutual Funds for Mandate Created via GROWW on 23Aug25. Ref No 1234567890."
    );
    expect(ruleId).toBe(BOI_UPI_MANDATE_PLATFORM_DEBIT_RULE.id);
    expect(parsed.amount).toBe(1000);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.accountLast4).toBe("1234");
    expect(parsed.merchant).toBe("GROWW");
    expect(parsed.ref).toBe("1234567890");
    expect(parsed.occurredAt).not.toBeNull();
  });
});

describe("Bank of India UPI mandate debit", () => {
  const sender = "AD-BOIIND-S";

  it("parses a UPI mandate debit without platform", () => {
    const { parsed, ruleId } = parse(
      sender,
      "Rs.2,500.00 debited A/cXX5678 towards NIPPON INDIA MUTUAL FUND for Mandate Created on 24Aug25. Ref No 987654321."
    );
    expect(ruleId).toBe(BOI_UPI_MANDATE_DEBIT_RULE.id);
    expect(parsed.amount).toBe(2500);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.accountLast4).toBe("5678");
    expect(parsed.merchant).toBe("NIPPON INDIA MUTUAL FUND");
    expect(parsed.ref).toBe("987654321");
    expect(parsed.occurredAt).not.toBeNull();
  });

  it("parses a UPI mandate debit with Autopay suffix stripped", () => {
    const { parsed, ruleId } = parse(
      sender,
      "Rs.1,500.00 debited A/cXX1234 towards ICCL - Mutual Funds - Autopay for Mandate Created on 23Aug25. Ref No 123456."
    );
    expect(ruleId).toBe(BOI_UPI_MANDATE_DEBIT_RULE.id);
    expect(parsed.amount).toBe(1500);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.accountLast4).toBe("1234");
    expect(parsed.merchant).toBe("ICCL - MUTUAL FUNDS"); // normalized merchant
    expect(parsed.ref).toBe("123456");
  });
});

describe("Bank of India generic debit", () => {
  const sender = "AD-BOI-S";

  it("parses a generic debit with merchant", () => {
    const { parsed, ruleId } = parse(
      sender,
      "Rs.1,500.00 debited A/cXX5468 to AMAZON via IMPS on 23Aug25. Ref No 123456."
    );
    expect(ruleId).toBe(BOI_GENERIC_DEBIT_RULE.id);
    expect(parsed.amount).toBe(1500);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.accountLast4).toBe("5468");
    expect(parsed.merchant).toBe("AMAZON");
    expect(parsed.ref).toBe("123456");
    expect(parsed.occurredAt).not.toBeNull();
  });

  it("parses a generic debit without merchant", () => {
    const { parsed, ruleId } = parse(
      sender,
      "Rs.500.00 debited A/cXX5468 on 23Aug25."
    );
    expect(ruleId).toBe(BOI_GENERIC_DEBIT_RULE.id);
    expect(parsed.amount).toBe(500);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.accountLast4).toBe("5468");
    expect(parsed.merchant).toBeNull();
  });
});

describe("Bank of India generic credit", () => {
  const sender = "AD-BOIBNK-S";

  it("parses a generic credit with merchant", () => {
    const { parsed, ruleId } = parse(
      sender,
      "Rs.10,000.00 credited A/cXX5468 from BOSS on 23Aug25. Ref No 123456."
    );
    expect(ruleId).toBe(BOI_GENERIC_CREDIT_RULE.id);
    expect(parsed.amount).toBe(10000);
    expect(parsed.type).toBe("CREDIT");
    expect(parsed.accountLast4).toBe("5468");
    expect(parsed.merchant).toBe("BOSS");
    expect(parsed.ref).toBe("123456");
    expect(parsed.occurredAt).not.toBeNull();
  });

  it("parses a generic credit without merchant", () => {
    const { parsed, ruleId } = parse(
      sender,
      "Rs.2,000.00 credited A/cXX5468 on 23Aug25."
    );
    expect(ruleId).toBe(BOI_GENERIC_CREDIT_RULE.id);
    expect(parsed.amount).toBe(2000);
    expect(parsed.type).toBe("CREDIT");
    expect(parsed.accountLast4).toBe("5468");
    expect(parsed.merchant).toBeNull();
  });
});

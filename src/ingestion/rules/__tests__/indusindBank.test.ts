/// <reference types="jest" />
import { parseMessage } from "@/ingestion/parser";
import { compileRule, type CompiledRule } from "@/ingestion/ruleEngine";
import {
  INDUSIND_BANK_RULES,
  INDUSIND_UPI_DEBIT_RULE,
  INDUSIND_UPI_CREDIT_RULE,
  INDUSIND_CARD_SPEND_RULE,
  INDUSIND_ATM_WITHDRAWAL_RULE,
  INDUSIND_DEPOSIT_RULE,
  INDUSIND_BAL_REF_DEBIT_RULE,
  INDUSIND_BAL_REF_CREDIT_RULE,
} from "@/db/seedIndusIndBank";

// Compile the seed rules the same way the app does at runtime.
const rules: CompiledRule[] = INDUSIND_BANK_RULES.flatMap((r) => {
  const c = compileRule(r);
  return c ? [c] : [];
});
const parse = (sender: string, body: string) => parseMessage(sender, body, rules);

describe("IndusInd Bank rules compile", () => {
  it("compiles every seed rule", () => {
    for (const r of INDUSIND_BANK_RULES) {
      expect(compileRule(r)).not.toBeNull();
    }
  });
});

describe("IndusInd Bank UPI Debit", () => {
  const sender = "VM-INDUSB";

  it("parses UPI debit with RRN/Ref no", () => {
    const { parsed, ruleId } = parse(
      sender,
      "Rs. 5,000.00 debited from A/c XX1234 towards merchant@ybl on 07-07-26. Ref no. 123456789012."
    );
    expect(ruleId).toBe(INDUSIND_UPI_DEBIT_RULE.id);
    expect(parsed.amount).toBe(5000);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.accountLast4).toBe("1234");
    expect(parsed.merchant).toBe("MERCHANT");
    expect(parsed.ref).toBe("123456789012");
    expect(parsed.occurredAt).not.toBeNull();
  });

  it("parses UPI debit with slash date and no ref", () => {
    const { parsed, ruleId } = parse(
      sender,
      "INR 150.50 debited from account 5678 towards swiggy@okaxis on 15/12/2025."
    );
    expect(ruleId).toBe(INDUSIND_UPI_DEBIT_RULE.id);
    expect(parsed.amount).toBe(150.5);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.accountLast4).toBe("5678");
    expect(parsed.merchant).toBe("SWIGGY");
    expect(parsed.occurredAt).not.toBeNull();
  });
});

describe("IndusInd Bank UPI Credit", () => {
  const sender = "VM-INDUSIND";

  it("parses UPI credit with Ref no", () => {
    const { parsed, ruleId } = parse(
      sender,
      "Rs. 1,000.00 credited to A/c XX1234 from sender@ybl on 07-07-26. Ref no. 123456789012."
    );
    expect(ruleId).toBe(INDUSIND_UPI_CREDIT_RULE.id);
    expect(parsed.amount).toBe(1000);
    expect(parsed.type).toBe("CREDIT");
    expect(parsed.accountLast4).toBe("1234");
    expect(parsed.merchant).toBe("SENDER");
    expect(parsed.ref).toBe("123456789012");
    expect(parsed.occurredAt).not.toBeNull();
  });

  it("parses UPI credit without ref", () => {
    const { parsed, ruleId } = parse(
      sender,
      "INR 250.00 credited to your A/c XX5678 from refund@phonepe on 10/10/26"
    );
    expect(ruleId).toBe(INDUSIND_UPI_CREDIT_RULE.id);
    expect(parsed.amount).toBe(250);
    expect(parsed.type).toBe("CREDIT");
    expect(parsed.accountLast4).toBe("5678");
    expect(parsed.merchant).toBe("REFUND");
    expect(parsed.occurredAt).not.toBeNull();
  });
});

describe("IndusInd Bank Card Spend", () => {
  const sender = "VM-INDUSB";

  it("parses card spent at merchant", () => {
    const { parsed, ruleId } = parse(
      sender,
      "Rs. 1,500.00 spent on IndusInd Bank Card XX1234 at AMAZON on 07-07-26. Ref 987654321."
    );
    expect(ruleId).toBe(INDUSIND_CARD_SPEND_RULE.id);
    expect(parsed.amount).toBe(1500);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.accountLast4).toBe("1234");
    expect(parsed.merchant).toBe("AMAZON");
    expect(parsed.ref).toBe("987654321");
    expect(parsed.occurredAt).not.toBeNull();
  });

  it("parses credit card spend", () => {
    const { parsed, ruleId } = parse(
      sender,
      "INR 550.00 purchase on IndusInd Credit Card 5678 at PVR CINEMAS on 12-12-25"
    );
    expect(ruleId).toBe(INDUSIND_CARD_SPEND_RULE.id);
    expect(parsed.amount).toBe(550);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.accountLast4).toBe("5678");
    expect(parsed.merchant).toBe("PVR CINEMAS");
    expect(parsed.occurredAt).not.toBeNull();
  });
});

describe("IndusInd Bank ATM Withdrawal", () => {
  const sender = "VM-INDUSIND";

  it("parses ATM cash withdrawal", () => {
    const { parsed, ruleId } = parse(
      sender,
      "Rs. 2,000.00 withdrawn from A/c XX1234 through ATM on 07-07-26."
    );
    expect(ruleId).toBe(INDUSIND_ATM_WITHDRAWAL_RULE.id);
    expect(parsed.amount).toBe(2000);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.accountLast4).toBe("1234");
    expect(parsed.merchant).toBe("Cash Withdrawal");
    expect(parsed.occurredAt).not.toBeNull();
  });
});

describe("IndusInd Bank Account Deposit", () => {
  const sender = "VM-INDUSB";

  it("parses account received deposit", () => {
    const { parsed, ruleId } = parse(
      sender,
      "Rs. 10,000.00 received from account XXXXXXX4321/MADMONEY on 07-07-26."
    );
    expect(ruleId).toBe(INDUSIND_DEPOSIT_RULE.id);
    expect(parsed.amount).toBe(10000);
    expect(parsed.type).toBe("CREDIT");
    expect(parsed.accountLast4).toBe("4321");
    expect(parsed.merchant).toBe("MADMONEY");
    expect(parsed.occurredAt).not.toBeNull();
  });
});

describe("IndusInd Bank Balance Reference Debit", () => {
  const sender = "VM-INDUSB";

  it("parses balance reference debit with UPI and ref", () => {
    const { parsed, ruleId } = parse(
      sender,
      "Rs. 5,000.00 debited from A/c XX1234 on 07-07-26. Ref no. 123456789012/UPI/MERCHANT.Bal: INR 10,000.00"
    );
    expect(ruleId).toBe(INDUSIND_BAL_REF_DEBIT_RULE.id);
    expect(parsed.amount).toBe(5000);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.accountLast4).toBe("1234");
    expect(parsed.merchant).toBe("MERCHANT");
    expect(parsed.ref).toBe("123456789012");
    expect(parsed.occurredAt).not.toBeNull();
  });

  it("parses balance reference debit without ref", () => {
    const { parsed, ruleId } = parse(
      sender,
      "INR 150.00 debited from A/c 5678 on 15/12/2025/SWIGGY.Bal: INR 1,200.00"
    );
    expect(ruleId).toBe(INDUSIND_BAL_REF_DEBIT_RULE.id);
    expect(parsed.amount).toBe(150);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.accountLast4).toBe("5678");
    expect(parsed.merchant).toBe("SWIGGY");
    expect(parsed.occurredAt).not.toBeNull();
  });
});

describe("IndusInd Bank Balance Reference Credit", () => {
  const sender = "VM-INDUSIND";

  it("parses balance reference credit with UPI and ref", () => {
    const { parsed, ruleId } = parse(
      sender,
      "Rs. 2,000.00 credited to A/c XX1234 on 07-07-26. Ref no. 123456789012/UPI/SENDER.Bal: INR 12,000.00"
    );
    expect(ruleId).toBe(INDUSIND_BAL_REF_CREDIT_RULE.id);
    expect(parsed.amount).toBe(2000);
    expect(parsed.type).toBe("CREDIT");
    expect(parsed.accountLast4).toBe("1234");
    expect(parsed.merchant).toBe("SENDER");
    expect(parsed.ref).toBe("123456789012");
    expect(parsed.occurredAt).not.toBeNull();
  });
});

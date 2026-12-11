/// <reference types="jest" />
import { compileRule, type CompiledRule } from "@/ingestion/ruleEngine";
import { runCompiledRule } from "@/ingestion/ruleEngine";
import {
  JUPITER_CARD_SPEND_RULE,
  JUPITER_UPI_CREDIT_RULE,
  JUPITER_UPI_DEBIT_RULE,
} from "@/db/seedJupiterBank";

function compile(rule: typeof JUPITER_UPI_DEBIT_RULE): CompiledRule {
  const c = compileRule(rule);
  if (!c) throw new Error(`failed to compile ${rule.id}`);
  return c;
}

describe("Jupiter Bank UPI debit", () => {
  const rule = compile(JUPITER_UPI_DEBIT_RULE);
  const sender = "AD-JTEDGE-S";

  it("parses a debit to a merchant VPA", () => {
    const parsed = runCompiledRule(
      rule,
      sender,
      "Rs. 500.00 debited from A/c ending 1234 to swiggy@ybl on 07-07-2026. UPI Ref no. 281751568470."
    );
    expect(parsed).not.toBeNull();
    expect(parsed!.amount).toBe(500);
    expect(parsed!.type).toBe("DEBIT");
    expect(parsed!.merchant).toBe("SWIGGY");
    expect(parsed!.accountLast4).toBe("1234");
    expect(parsed!.ref).toBe("281751568470");
    expect(parsed!.occurredAt).not.toBeNull();
  });

  it("parses a debit with a comma-formatted amount", () => {
    const parsed = runCompiledRule(
      rule,
      sender,
      "Rs. 1,250.50 debited from A/c ending 9988 to rahul.k@okaxis on 15-06-26. UPI Ref no. 998877665544"
    );
    expect(parsed).not.toBeNull();
    expect(parsed!.amount).toBe(1250.5);
    expect(parsed!.type).toBe("DEBIT");
    expect(parsed!.merchant).toBe("RAHUL.K");
    expect(parsed!.accountLast4).toBe("9988");
    expect(parsed!.ref).toBe("998877665544");
  });
});

describe("Jupiter Bank UPI credit", () => {
  const rule = compile(JUPITER_UPI_CREDIT_RULE);
  const sender = "AD-JTEDGE-S";

  it("parses a credit from a merchant VPA", () => {
    const parsed = runCompiledRule(
      rule,
      sender,
      "Rs. 1,000.00 credited to A/c ending 4321 on 07-07-2026 from anita@okicici. UPI Ref no. 987654321098"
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
      "Rs. 250.00 credited to A/c ending 4321 on 03-07-26 from 9876543210@paytm. UPI Ref no. 112233445566"
    );
    expect(parsed).not.toBeNull();
    expect(parsed!.amount).toBe(250);
    expect(parsed!.type).toBe("CREDIT");
    expect(parsed!.merchant).toBe("9876543210");
    expect(parsed!.accountLast4).toBe("4321");
  });
});

describe("Jupiter Bank credit-card spend", () => {
  const rule = compile(JUPITER_CARD_SPEND_RULE);
  const sender = "AD-JTEDGE-T";

  it("parses a card spend with a four-digit year", () => {
    const parsed = runCompiledRule(
      rule,
      sender,
      "Rs. 130.00 debited to your Edge CSB Bank RuPay Credit Card ending 6852 at ZOMATO on 07-07-2026"
    );
    expect(parsed).not.toBeNull();
    expect(parsed!.amount).toBe(130);
    expect(parsed!.type).toBe("DEBIT");
    expect(parsed!.merchant).toBe("ZOMATO");
    expect(parsed!.accountLast4).toBe("6852");
    expect(parsed!.occurredAt).not.toBeNull();
  });

  it("parses a card spend with a spent keyword and two-digit year", () => {
    const parsed = runCompiledRule(
      rule,
      sender,
      "Rs. 899.00 spent on your Edge CSB Bank RuPay Credit Card ending 7788 at BIG BAZAAR on 05-07-26"
    );
    expect(parsed).not.toBeNull();
    expect(parsed!.amount).toBe(899);
    expect(parsed!.type).toBe("DEBIT");
    expect(parsed!.merchant).toBe("BIG BAZAAR");
    expect(parsed!.accountLast4).toBe("7788");
  });
});

/// <reference types="jest" />
import { compileRule, type CompiledRule } from "@/ingestion/ruleEngine";
import { parseMessage } from "@/ingestion/parser";
import { prefilter } from "@/ingestion/prefilter";
import { BANDHAN_BANK_RULES } from "@/db/seedBandhanBank";
import type { SenderAllowEntry } from "@/types";

const rules: CompiledRule[] = BANDHAN_BANK_RULES.flatMap((r) => {
  const c = compileRule(r);
  return c ? [c] : [];
});

const parse = (sender: string, body: string) => parseMessage(sender, body, rules);

const allow: SenderAllowEntry[] = [
  { id: "1", pattern: "*BANDHAN*", label: "Bandhan Bank", enabled: true },
  { id: "2", pattern: "*BDNSMS*", label: "Bandhan Bank DLT 1", enabled: true },
  { id: "3", pattern: "*BANDHN*", label: "Bandhan Bank DLT 2", enabled: true },
];

describe("prefilter", () => {
  it("allows realistic Bandhan Bank senders and rejects promo/OTP", () => {
    const validBody =
      "Dear Customer, your account XXXXXXXXXX1234 is credited with INR 3.00 on 01-OCT-2025 towards interest. Bandhan Bank";
    const otpBody =
      "OTP is 123456 to login to your Bandhan Bank NetBanking account. Do not share.";

    expect(prefilter("AD-BDNSMS-S", validBody, allow)).toBe(true);
    expect(prefilter("XY-BANDHN-S", validBody, allow)).toBe(true);
    expect(prefilter("BANDHAN-SMS", validBody, allow)).toBe(true);
    expect(prefilter("AD-BDNSMS-S", otpBody, allow)).toBe(false);
    expect(prefilter("AX-OTHERBK-S", validBody, allow)).toBe(false);
  });
});

describe("Bandhan Bank Rules", () => {
  it("parses interest credit (general credit format)", () => {
    const body =
      "Dear Customer, your account XXXXXXXXXX1234 is credited with INR 3.00 on 01-OCT-2025 towards interest. Bandhan Bank";
    const { parsed, ruleId } = parse("AD-BDNSMS-S", body);

    expect(ruleId).toBe("bandhan-credit-v1");
    expect(parsed.amount).toBe(3);
    expect(parsed.type).toBe("CREDIT");
    expect(parsed.merchant).toBe("INTEREST");
    expect(parsed.accountLast4).toBe("1234");
    expect(parsed.occurredAt).not.toBeNull();
  });

  it("parses general credit message", () => {
    const body =
      "Dear Customer, your account XXXXXXXXXX5678 is credited with INR 10,000.50 on 10-OCT-2025 towards Salary. Bandhan Bank";
    const { parsed, ruleId } = parse("XY-BANDHN-S", body);

    expect(ruleId).toBe("bandhan-credit-v1");
    expect(parsed.amount).toBe(10000.5);
    expect(parsed.type).toBe("CREDIT");
    expect(parsed.merchant).toBe("SALARY");
    expect(parsed.accountLast4).toBe("5678");
    expect(parsed.occurredAt).not.toBeNull();
  });

  it("parses general debit message", () => {
    const body =
      "Dear Customer, your account XXXXXXXXXX5678 is debited with INR 1,200.00 on 12-OCT-2025 towards Rent. Bandhan Bank";
    const { parsed, ruleId } = parse("XY-BANDHN-S", body);

    expect(ruleId).toBe("bandhan-debit-v1");
    expect(parsed.amount).toBe(1200);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.merchant).toBe("RENT");
    expect(parsed.accountLast4).toBe("5678");
    expect(parsed.occurredAt).not.toBeNull();
  });

  it("parses UPI credit / deposit transaction", () => {
    const body =
      "INR 25,000.00 deposited to A/c XXXXXXXXXX1234 towards UPI/CR/C224513287910/JOHN DOE/u on 03-OCT-2025 . Clear Bal is INR 30,123.00 . Bandhan Bank.";
    const { parsed, ruleId } = parse("BANDHAN-SMS", body);

    expect(ruleId).toBe("bandhan-upi-credit-v1");
    expect(parsed.amount).toBe(25000);
    expect(parsed.type).toBe("CREDIT");
    expect(parsed.merchant).toBe("JOHN DOE");
    expect(parsed.accountLast4).toBe("1234");
    expect(parsed.ref).toBe("C224513287910");
    expect(parsed.occurredAt).not.toBeNull();
  });

  it("parses UPI debit transaction", () => {
    const body =
      "INR 500.00 debited from A/c XXXXXXXXXX1234 towards UPI/DR/C224513287910/AMAZON PAY/u on 03-OCT-2025 . Clear Bal is INR 29,623.00 . Bandhan Bank.";
    const { parsed, ruleId } = parse("BANDHAN-SMS", body);

    expect(ruleId).toBe("bandhan-upi-debit-v1");
    expect(parsed.amount).toBe(500);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.merchant).toBe("AMAZON PAY");
    expect(parsed.accountLast4).toBe("1234");
    expect(parsed.ref).toBe("C224513287910");
    expect(parsed.occurredAt).not.toBeNull();
  });
});

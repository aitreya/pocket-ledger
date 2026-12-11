/// <reference types="jest" />
import { computeHash } from "@/ingestion/dedup";
import { parseMessage } from "@/ingestion/parser";
import { prefilter } from "@/ingestion/prefilter";
import { compileRule, type CompiledRule } from "@/ingestion/ruleEngine";
import { SEED_PARSING_RULES } from "@/db/seedParsingRules";
import { YES_BANK_RCS_RULE } from "@/db/seedYesBankRcs";
import type { SenderAllowEntry } from "@/types";

// Compile the seed (built-in) rules the same way the app does at runtime.
const rules: CompiledRule[] = [...SEED_PARSING_RULES, YES_BANK_RCS_RULE].flatMap(
  (r) => {
    const c = compileRule(r);
    return c ? [c] : [];
  }
);
const parse = (sender: string, body: string) => parseMessage(sender, body, rules);

const allow: SenderAllowEntry[] = [
  { id: "1", pattern: "*HDFCBK", label: "HDFC", enabled: true },
  { id: "2", pattern: "*ICICIT", label: "ICICI", enabled: true },
  { id: "3", pattern: "*SLCBNK", label: "slice", enabled: true },
];

describe("prefilter", () => {
  it("rejects OTP-generation messages even with an amount", () => {
    const otp =
      "OTP is 123456 for txn of INR 245.50 at ZOMATO LIMI on HDFC Bank card ending 4321. Valid till 09:03. Do not share OTP for security reasons";
    expect(prefilter("JM-HDFCBK-S", otp, allow)).toBe(false);
  });

  it('keeps a legit "without OTP/PIN" transaction', () => {
    const body =
      "Rs.199 without OTP/PIN HDFC Bank Card x4321 At NETFLIX On 2026-06-10:09:11:31.Not U? Block&Reissue:Call 18002586161";
    expect(prefilter("AD-HDFCBK-S", body, allow)).toBe(true);
  });

  it("rejects senders not on the allowlist", () => {
    expect(prefilter("DM-PROMO", "Rs.100 off your next order!", allow)).toBe(false);
  });
});

describe("HDFC", () => {
  it("parses a card spend", () => {
    const { parsed, ruleId } = parse(
      "JM-HDFCBK-S",
      "Spent Rs.245.50 On HDFC Bank Card 4321 At ZOMATO On 2026-06-28:21:00:24.Not You?"
    );
    expect(ruleId).toBe("hdfc-card-spent-v1");
    expect(parsed.amount).toBe(245.50);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.merchant).toBe("ZOMATO");
    expect(parsed.accountLast4).toBe("4321");
  });

  it("strips the RAZ* gateway prefix from the merchant", () => {
    const { parsed } = parse(
      "JM-HDFCBK-S",
      "Spent Rs.160 On HDFC Bank Card 4321 At RAZ*Swiggy On 2026-06-20:18:29:10."
    );
    expect(parsed.amount).toBe(160);
    expect(parsed.merchant).toBe("SWIGGY");
  });

  it("parses a multi-line UPI sent", () => {
    const body =
      "Sent Rs.100000.00\nFrom HDFC Bank A/C *6789\nTo slice small finance bank\nOn 28/06/26\nRef 512345678916\nNot You?";
    const { parsed, ruleId } = parse("AD-HDFCBK-S", body);
    expect(ruleId).toBe("hdfc-upi-sent-v1");
    expect(parsed.amount).toBe(100000);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.accountLast4).toBe("6789");
    expect(parsed.ref).toBe("512345678916");
  });

  it("parses a credit alert as CREDIT", () => {
    const body =
      "Credit Alert!\nRs.24750.00 credited to HDFC Bank A/c XX6789 on 21-06-26 from VPA anilk1990@okicici (UPI 512345678913)";
    const { parsed } = parse("JM-HDFCBK-S", body);
    expect(parsed.amount).toBe(24750);
    expect(parsed.type).toBe("CREDIT");
    expect(parsed.accountLast4).toBe("6789");
  });

  it("parses a salary credit", () => {
    const body =
      "Rs.75,000.00 deposited in HDFC Bank A/c XX5678 on 01-Jul-26 for NEFT Cr-HDFC0001234-JUL 2026 SALARY-ACME CORP. Avl bal INR 85,000.00";
    const { parsed, ruleId } = parse("JM-HDFCBK-S", body);
    expect(ruleId).toBe("hdfc-salary-credit-v1");
    expect(parsed.amount).toBe(75000);
    expect(parsed.type).toBe("CREDIT");
    expect(parsed.merchant).toBe("ACME CORP");
    expect(parsed.accountLast4).toBe("5678");
  });

  it("parses a NEFT/RTGS credit", () => {
    const body =
      "Rs.50,000.00 deposited in HDFC Bank A/c XX1234 on 05-Jul-26 for NEFT Cr-HDFC0001234-ACME VENDORS PVT LTD-JOHN DOE-N123456789012. Avl bal INR 60,000.00";
    const { parsed, ruleId } = parse("JM-HDFCBK-S", body);
    expect(ruleId).toBe("hdfc-neft-rtgs-credit-v1");
    expect(parsed.amount).toBe(50000);
    expect(parsed.type).toBe("CREDIT");
    expect(parsed.merchant).toBe("ACME VENDORS PVT LTD");
    expect(parsed.accountLast4).toBe("1234");
  });

  it("parses an ATM withdrawal", () => {
    const body =
      "Rs.4,000.00 withdrawn From HDFC Bank Card x4321 At HDFC BANK ATM MG ROAD On 2026-06-20:14:22:10.Not You?Call 18002586161";
    const { parsed, ruleId } = parse("JM-HDFCBK-S", body);
    expect(ruleId).toBe("hdfc-atm-withdrawal-v1");
    expect(parsed.amount).toBe(4000);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.merchant).toBe("HDFC BANK ATM MG ROAD");
    expect(parsed.accountLast4).toBe("4321");
  });

  it("parses a 'spent on Card' variant", () => {
    const body = "Rs.1,200.00 spent on Card XX4321 at AMAZON on 05-Jul-26. Avl Limit: Rs.50,000.00";
    const { parsed, ruleId } = parse("JM-HDFCBK-S", body);
    expect(ruleId).toBe("hdfc-card-spent-v2");
    expect(parsed.amount).toBe(1200);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.merchant).toBe("AMAZON");
    expect(parsed.accountLast4).toBe("4321");
  });

  it("parses a UPI debit via VPA", () => {
    const body =
      "Rs.500.00 debited from HDFC Bank A/c XX1234 on 05-07-26 to VPA merchant@bank (UPI 123456789012). Not you? Call 18002586161";
    const { parsed, ruleId } = parse("JM-HDFCBK-S", body);
    expect(ruleId).toBe("hdfc-upi-debit-vpa-v1");
    expect(parsed.amount).toBe(500);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.merchant).toBe("MERCHANT@BANK");
    expect(parsed.accountLast4).toBe("1234");
    expect(parsed.ref).toBe("123456789012");
  });

  it("parses a credit card refund", () => {
    const body = "Refund initiated: Amt: Rs.500.00 on HDFC Bank Credit Card 4321. Not you? Call 18002586161";
    const { parsed, ruleId } = parse("JM-HDFCBK-S", body);
    expect(ruleId).toBe("hdfc-cc-refund-v1");
    expect(parsed.amount).toBe(500);
    expect(parsed.type).toBe("CREDIT");
    expect(parsed.merchant).toBe("HDFC CREDIT CARD REFUND");
    expect(parsed.accountLast4).toBe("4321");
  });
});

describe("ICICI", () => {
  it("parses a card spend with a comma amount", () => {
    const { parsed, ruleId } = parse(
      "JX-ICICIT-S",
      "INR 1,494.00 spent using ICICI Bank Card XX8642 on 22-Apr-26 on AMAZON PAY IN E. Avl Limit: INR 1,50,000.00. If not you, call 1800 2662"
    );
    expect(ruleId).toBe("icici-card-spent-v1");
    expect(parsed.amount).toBe(1494);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.merchant).toBe("AMAZON PAY IN E");
    expect(parsed.accountLast4).toBe("8642");
  });

  it("parses a UPI debit", () => {
    const body =
      "ICICI Bank Acct XX1234 debited for Rs.500.00 towards AMAZON PAY for UPI:507912345678. Avl Bal Rs.10,000.00";
    const { parsed, ruleId } = parse("JX-ICICIT-S", body);
    expect(ruleId).toBe("icici-upi-debit-v1");
    expect(parsed.amount).toBe(500);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.merchant).toBe("AMAZON PAY");
    expect(parsed.accountLast4).toBe("1234");
    expect(parsed.ref).toBe("507912345678");
  });

  it("parses a UPI credit", () => {
    const body =
      "ICICI Bank Acct XX1234 credited with Rs.1,000.00 from JOHN DOE. UPI:507912345678. Avl Bal Rs.11,000.00";
    const { parsed, ruleId } = parse("JX-ICICIT-S", body);
    expect(ruleId).toBe("icici-upi-credit-v1");
    expect(parsed.amount).toBe(1000);
    expect(parsed.type).toBe("CREDIT");
    expect(parsed.merchant).toBe("JOHN DOE");
    expect(parsed.accountLast4).toBe("1234");
    expect(parsed.ref).toBe("507912345678");
  });

  it("parses a cash deposit", () => {
    const body = "Acct XX5678 credited with Rs.5,000.00 Info BY CASH. Avl Bal Rs.15,000.00";
    const { parsed, ruleId } = parse("JX-ICICIT-S", body);
    expect(ruleId).toBe("icici-cash-deposit-v1");
    expect(parsed.amount).toBe(5000);
    expect(parsed.type).toBe("CREDIT");
    expect(parsed.merchant).toBe("CASH DEPOSIT");
    expect(parsed.accountLast4).toBe("5678");
  });

  it("parses a cash withdrawal", () => {
    const body = "Acct XX9012 debited with Rs.2,000.00 CASH WDL. Avl Bal Rs.8,000.00";
    const { parsed, ruleId } = parse("JX-ICICIT-S", body);
    expect(ruleId).toBe("icici-cash-withdrawal-v1");
    expect(parsed.amount).toBe(2000);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.merchant).toBe("CASH WITHDRAWAL");
    expect(parsed.accountLast4).toBe("9012");
  });

  it("parses a salary credit", () => {
    const body =
      "Acct XX3456 credited with Rs.75,000.00 Info INF*000169831922*IQBO SAL FE. Avl Bal Rs.85,000.00";
    const { parsed, ruleId } = parse("JX-ICICIT-S", body);
    expect(ruleId).toBe("icici-salary-credit-v1");
    expect(parsed.amount).toBe(75000);
    expect(parsed.type).toBe("CREDIT");
    expect(parsed.merchant).toBe("SALARY");
    expect(parsed.accountLast4).toBe("3456");
  });

  it("parses an AutoPay subscription debit", () => {
    const body = "Rs.649.00 debited towards AutoPay for Netflix subscription. Ref:12345";
    const { parsed, ruleId } = parse("JX-ICICIT-S", body);
    expect(ruleId).toBe("icici-autopay-debit-v1");
    expect(parsed.amount).toBe(649);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.merchant).toBe("AUTOPAY SUBSCRIPTION");
  });
});

describe("slice", () => {
  it("parses a UPI sent to a person", () => {
    const { parsed, ruleId } = parse(
      "VK-SLCBNK-S",
      "Rs. 308 sent from a/c xx2468 on 28-Jun-26 to Ramesh Gupta (UPI Ref: 512345678911). Not you? Call 08048329999 - slice"
    );
    expect(ruleId).toBe("slice-upi-sent-v1");
    expect(parsed.amount).toBe(308);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.merchant).toBe("RAMESH GUPTA");
    expect(parsed.accountLast4).toBe("2468");
  });

  it("parses a credit-card spend at a merchant", () => {
    const { parsed } = parse(
      "VA-SLCBNK-S",
      "Rs. 268 spent on your credit card xx1357 at Blinkit on 27-Jun-26 (UPI Ref: 512345678912). Not you? - slice"
    );
    expect(parsed.amount).toBe(268);
    expect(parsed.merchant).toBe("BLINKIT");
    expect(parsed.accountLast4).toBe("1357");
  });

  it("parses a Slice SFB card transaction", () => {
    const body = "Your transaction of Rs. 2.07 at FamAppbyTriO from a/c XX1234 is successful. Avl. Bal. Rs. 2,203.56";
    const { parsed, ruleId } = parse("JD-SLCEIT-S", body);
    expect(ruleId).toBe("slice-sfb-card-txn-v1");
    expect(parsed.amount).toBe(2.07);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.merchant).toBe("FAMAPPBYTRIO");
    expect(parsed.accountLast4).toBe("1234");
  });

  it("parses a Slice SFB UPI credit", () => {
    const body = "Rs.500.00 received in slice A/c XX1234 from NASIMUDDIN KHAN via UPI (Ref ID: 212756500000)";
    const { parsed, ruleId } = parse("VA-SLCBNK-S", body);
    expect(ruleId).toBe("slice-sfb-upi-credit-v1");
    expect(parsed.amount).toBe(500);
    expect(parsed.type).toBe("CREDIT");
    expect(parsed.merchant).toBe("NASIMUDDIN KHAN");
    expect(parsed.accountLast4).toBe("1234");
    expect(parsed.ref).toBe("212756500000");
  });

  it("parses a Slice AutoPay debit", () => {
    const body = "paid Rs.1 from slice a/c XX1234 to OpenAI LLC on 25-May-26 via UPI AutoPay";
    const { parsed, ruleId } = parse("VA-SLCBNK-S", body);
    expect(ruleId).toBe("slice-autopay-debit-v1");
    expect(parsed.amount).toBe(1);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.merchant).toBe("OPENAI LLC");
    expect(parsed.accountLast4).toBe("1234");
  });
});

describe("YES Bank (RCS)", () => {
  const sender = "yes_bank_smxdvj2s_agent@rbm.goog";
  const rcsAllow: SenderAllowEntry[] = [
    { id: "4", pattern: "*YES_BANK*", label: "YES Bank (RCS)", enabled: true },
  ];

  it("passes the RCS-style sender through the pre-filter", () => {
    const body =
      "INR 500.00 spent on YES BANK Card X9753 @UPI_SUNRISE 02-07-2026 07:45:35 pm. Avl Lmt INR 150,000.00. SMS BLKCC 9753 to 9840909000 if not you";
    expect(prefilter(sender, body, rcsAllow)).toBe(true);
  });

  it("parses a card spend with a single-word UPI payee", () => {
    const { parsed, ruleId } = parse(
      sender,
      "INR 500.00 spent on YES BANK Card X9753 @UPI_SUNRISE 02-07-2026 07:45:35 pm. Avl Lmt INR 150,000.00. SMS BLKCC 9753 to 9840909000 if not you"
    );
    expect(ruleId).toBe("yesbank-card-spend-rcs-v1");
    expect(parsed.amount).toBe(500);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.merchant).toBe("SUNRISE");
    expect(parsed.accountLast4).toBe("9753");
    expect(parsed.occurredAt).not.toBeNull();
  });

  it("parses a card spend with a multi-word UPI payee", () => {
    const { parsed, ruleId } = parse(
      sender,
      "INR 48.00 spent on YES BANK Card X9753 @UPI_SURESH NAIR 24-06-2026 09:42:36 pm. Avl Lmt INR 150,500.00. SMS BLKCC 9753 to 9840909000 if not you"
    );
    expect(ruleId).toBe("yesbank-card-spend-rcs-v1");
    expect(parsed.amount).toBe(48);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.merchant).toBe("SURESH NAIR");
    expect(parsed.accountLast4).toBe("9753");
  });
});

describe("declarative engine", () => {
  it("supports a user-added rule for a new bank (Kotak)", () => {
    const kotak = compileRule({
      id: "user-kotak-upi",
      label: "Kotak UPI debit",
      senderPattern: "*KOTAKB",
      bodyPattern:
        "Sent Rs\\.?(?<amount>[\\d,]+(?:\\.\\d+)?) from Kotak Bank AC (?<last4>X*\\d+) to (?<merchant>.+?) on (?<date>\\d{2}-\\d{2}-\\d{2})",
      typeMode: "DEBIT",
      dateFormats: ["dd-MM-yy"],
    });
    expect(kotak).not.toBeNull();
    const { parsed, ruleId } = parseMessage(
      "AX-KOTAKB-S",
      "Sent Rs.450 from Kotak Bank AC X1234 to SWIGGY on 28-06-26",
      [kotak as CompiledRule]
    );
    expect(ruleId).toBe("user-kotak-upi");
    expect(parsed.amount).toBe(450);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.merchant).toBe("SWIGGY");
    expect(parsed.accountLast4).toBe("1234");
  });

  it("falls back to the generic rule when no rule matches", () => {
    const { parsed, ruleId } = parse(
      "AX-UNKNOWN",
      "Rs. 500 debited from your account to AMAZON"
    );
    expect(ruleId).toBe("upi-generic-v1");
    expect(parsed.amount).toBe(500);
    expect(parsed.type).toBe("DEBIT");
  });
});

describe("dedup hash", () => {
  it("is stable for identical input and differs by timestamp", () => {
    const a = computeHash("VM-HDFCBK", "hello", 1000);
    const b = computeHash("VM-HDFCBK", "hello", 1000);
    const c = computeHash("VM-HDFCBK", "hello", 2000);
    expect(a).toBe(b);
    expect(a).not.toBe(c);
  });
});

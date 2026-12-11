/// <reference types="jest" />
import { parseMessage } from "@/ingestion/parser";
import { compileRule, type CompiledRule, type RuleSpec } from "@/ingestion/ruleEngine";

const compile = (spec: RuleSpec) => compileRule(spec) as CompiledRule;

// A broad SMS rule that would also match the email's wording.
const smsRule = compile({
  id: "sms-broad",
  label: "SMS broad",
  senderPattern: "*HDFC*",
  bodyPattern: String.raw`Rs\.?\s*(?<amount>[\d,]+(?:\.\d+)?) is debited`,
  typeMode: "DEBIT",
});
const emailRule = compile({
  id: "email-h5",
  label: "HDFC UPI debit (email)",
  senderPattern: "alerts@hdfcbank.bank.in",
  bodyPattern: String.raw`Rs\.(?<amount>[\d,]+(?:\.\d+)?) is debited from your account ending (?<last4>\d{4}) towards VPA \S+ \((?<merchant>[^)]+)\)`,
  typeMode: "DEBIT",
  channel: "EMAIL",
});
const anyRule = compile({
  id: "any",
  label: "Any channel",
  senderPattern: null,
  bodyPattern: String.raw`PAID (?<amount>\d+)`,
  typeMode: "DEBIT",
  channel: "ANY",
});

const h5 =
  "Rs.250.00 is debited from your account ending 2222 towards VPA ******1234@upi (JOHN DOE) on 14-11-26.\nUPI transaction reference no.: 100000000005.";

describe("channel-aware parsing", () => {
  it("rules default to SMS", () => {
    expect(smsRule.channel).toBe("SMS");
  });

  it("an SMS rule never runs on an email", () => {
    const { ruleId } = parseMessage("alerts@hdfcbank.bank.in", h5, [smsRule, emailRule], { channel: "EMAIL" });
    expect(ruleId).toBe("email-h5");
  });

  it("an email rule never runs on an SMS", () => {
    const { ruleId } = parseMessage("AD-HDFCBK", h5, [emailRule, smsRule]);
    expect(ruleId).toBe("sms-broad");
  });

  it("ANY rules run on both", () => {
    expect(parseMessage("x", "PAID 5", [anyRule], { channel: "EMAIL" }).ruleId).toBe("any");
    expect(parseMessage("x", "PAID 5", [anyRule]).ruleId).toBe("any");
  });

  it("takes the payee from the parentheses and drops the masked VPA", () => {
    const { parsed } = parseMessage("alerts@hdfcbank.bank.in", h5, [emailRule], { channel: "EMAIL" });
    expect(parsed.amount).toBe(250);
    expect(parsed.merchant).toBe("JOHN DOE");
    expect(parsed.accountLast4).toBe("2222");
    expect(parsed.upiId).toBeNull();
    expect(parsed.upiClass).toBeNull();
  });
});

describe("generic fallback", () => {
  const promo = "Get Rs. 500 off on your next order at Example Store.";

  it("is skipped for email: no amount, no rule", () => {
    const { parsed, ruleId } = parseMessage("alerts@hdfcbank.bank.in", promo, [smsRule], { channel: "EMAIL" });
    expect(ruleId).toBeNull();
    expect(parsed.amount).toBeNull();
  });

  it("still runs for SMS", () => {
    expect(parseMessage("AD-XYZ", promo, []).ruleId).toBe("upi-generic-v1");
  });

  it("runs for email when forced", () => {
    const { ruleId, parsed } = parseMessage("x@y.in", promo, [], { channel: "EMAIL", allowFallback: true });
    expect(ruleId).toBe("upi-generic-v1");
    expect(parsed.amount).toBe(500);
  });
});

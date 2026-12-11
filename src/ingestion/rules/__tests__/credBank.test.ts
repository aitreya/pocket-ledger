/// <reference types="jest" />
import { parseMessage } from "@/ingestion/parser";
import { prefilter } from "@/ingestion/prefilter";
import { compileRule, type CompiledRule } from "@/ingestion/ruleEngine";
import { CRED_PAYMENT_RULE } from "@/db/seedCredBank";
import type { SenderAllowEntry } from "@/types";

const compiledRules: CompiledRule[] = [compileRule(CRED_PAYMENT_RULE)!];
const parse = (sender: string, body: string) => parseMessage(sender, body, compiledRules);

const allow: SenderAllowEntry[] = [
  { id: "cred-1", pattern: "*-CREDIN-S", label: "CRED", enabled: true },
  { id: "cred-2", pattern: "*-CRED-S", label: "CRED", enabled: true },
  { id: "cred-3", pattern: "*-CRED-T", label: "CRED", enabled: true },
  { id: "cred-4", pattern: "CRED", label: "CRED", enabled: true },
  { id: "cred-5", pattern: "CREDIN", label: "CRED", enabled: true },
];

describe("CRED Prefilter", () => {
  it("allows valid CRED senders and bodies", () => {
    const body = "Payment of Rs.10,000 has been successfully credited towards your ICICI Bank Credit Card. Your payment was settled in 3 seconds - CRED";
    expect(prefilter("JK-CREDIN-S", body, allow)).toBe(true);
    expect(prefilter("AX-CRED-S", body, allow)).toBe(true);
    expect(prefilter("CRED", body, allow)).toBe(true);
  });

  it("rejects non-allowlist senders", () => {
    const body = "Payment of Rs.10,000 has been successfully credited towards your ICICI Bank Credit Card. Your payment was settled in 3 seconds - CRED";
    expect(prefilter("AX-OTHER", body, allow)).toBe(false);
  });

  it("rejects message with no money signal", () => {
    const body = "Welcome to CRED! Enjoy exclusive rewards.";
    expect(prefilter("CRED", body, allow)).toBe(false);
  });
});

describe("CRED Parser", () => {
  it("parses ICICI credit card bill payment from CRED", () => {
    const { parsed, ruleId } = parse(
      "JK-CREDIN-S",
      "Payment of Rs.10,000 has been successfully credited towards your ICICI Bank Credit Card. Your payment was settled in 3 seconds - CRED"
    );
    expect(ruleId).toBe("cred-payment-v1");
    expect(parsed.amount).toBe(10000);
    expect(parsed.type).toBe("CREDIT");
    expect(parsed.merchant).toBe("ICICI BANK CREDIT CARD");
    expect(parsed.accountLast4).toBeNull();
  });

  it("parses HDFC credit card bill payment with space after Rs.", () => {
    const { parsed, ruleId } = parse(
      "AX-CRED-S",
      "Payment of Rs. 4,500 has been successfully credited towards your HDFC Bank Credit Card. Your payment was settled in 2 seconds - CRED"
    );
    expect(ruleId).toBe("cred-payment-v1");
    expect(parsed.amount).toBe(4500);
    expect(parsed.type).toBe("CREDIT");
    expect(parsed.merchant).toBe("HDFC BANK CREDIT CARD");
    expect(parsed.accountLast4).toBeNull();
  });

  it("parses SBI credit card bill payment without successfully", () => {
    const { parsed, ruleId } = parse(
      "CRED",
      "Payment of Rs.780 has been credited towards your SBI Credit Card. Your payment was settled in 5 seconds - CRED"
    );
    expect(ruleId).toBe("cred-payment-v1");
    expect(parsed.amount).toBe(780);
    expect(parsed.type).toBe("CREDIT");
    expect(parsed.merchant).toBe("SBI CREDIT CARD");
    expect(parsed.accountLast4).toBeNull();
  });
});

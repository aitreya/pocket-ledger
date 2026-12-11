/// <reference types="jest" />
import { parseMessage } from "@/ingestion/parser";
import { prefilter } from "@/ingestion/prefilter";
import { compileRule, type CompiledRule } from "@/ingestion/ruleEngine";
import { HDFCMF_RULES } from "@/db/seedhdfcMfBank";
import type { SenderAllowEntry } from "@/types";

const rules: CompiledRule[] = HDFCMF_RULES.flatMap((r) => {
  const c = compileRule(r);
  return c ? [c] : [];
});

const parse = (sender: string, body: string) => parseMessage(sender, body, rules);

const allow: SenderAllowEntry[] = [
  { id: "hdfcmf-allow-1", pattern: "*HDFCMF*", label: "HDFC Mutual Fund", enabled: true },
];

describe("HDFC Mutual Fund Prefilter", () => {
  it("rejects OTP messages", () => {
    const otp = "OTP is 123456 to process transaction of Rs. 5,000 under HDFC Top 100 Fund. Do not share.";
    expect(prefilter("AD-HDFCMF-AC", otp, allow)).toBe(false);
  });

  it("accepts valid transaction messages", () => {
    const txn = "SIP Purchase of Rs. 5,000.00 under HDFC Top 100 Fund - Growth for Folio No. 123456 has been processed.";
    expect(prefilter("AD-HDFCMF-AC", txn, allow)).toBe(true);
  });
});

describe("HDFC Mutual Fund Parser Rules", () => {
  it("parses SIP Purchase", () => {
    const body = "SIP Purchase of Rs. 5,000.00 under HDFC Top 100 Fund - Growth for Folio No. 123456 has been processed.";
    const { parsed, ruleId } = parse("AD-HDFCMF-AC", body);
    expect(ruleId).toBe("hdfcmf-purchase-v1");
    expect(parsed.amount).toBe(5000);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.merchant).toBe("HDFC TOP 100 FUND - GROWTH");
    expect(parsed.ref).toBe("123456");
  });

  it("parses Purchase with date", () => {
    const body = "Purchase of Rs. 10,000.00 under HDFC Mid-Cap Opportunities Fund for Folio No. 9876543 on 07-Jul-2026";
    const { parsed, ruleId } = parse("VM-HDFCMF", body);
    expect(ruleId).toBe("hdfcmf-purchase-v1");
    expect(parsed.amount).toBe(10000);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.merchant).toBe("HDFC MID-CAP OPPORTUNITIES FUND");
    expect(parsed.ref).toBe("9876543");
    expect(parsed.occurredAt).not.toBeNull();
  });

  it("parses Redemption", () => {
    const body = "Redemption of Rs. 2,500 under HDFC Liquid Fund for Folio 12345/67 on 07/07/2026";
    const { parsed, ruleId } = parse("VM-HDFCMF", body);
    expect(ruleId).toBe("hdfcmf-redemption-v1");
    expect(parsed.amount).toBe(2500);
    expect(parsed.type).toBe("CREDIT");
    expect(parsed.merchant).toBe("HDFC LIQUID FUND");
    expect(parsed.ref).toBe("12345/67");
    expect(parsed.occurredAt).not.toBeNull();
  });
});

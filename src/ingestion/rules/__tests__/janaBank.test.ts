/// <reference types="jest" />
import { parseMessage } from "@/ingestion/parser";
import { prefilter } from "@/ingestion/prefilter";
import { compileRule, type CompiledRule } from "@/ingestion/ruleEngine";
import { JANA_BANK_RULES } from "@/db/seedjanaBank";
import type { SenderAllowEntry } from "@/types";

const rules: CompiledRule[] = JANA_BANK_RULES.flatMap((r) => {
  const c = compileRule(r);
  return c ? [c] : [];
});

const parse = (sender: string, body: string) => parseMessage(sender, body, rules);

const allow: SenderAllowEntry[] = [
  { id: "1", pattern: "*JANABK*", label: "Jana Small Finance Bank", enabled: true },
  { id: "2", pattern: "*JANASFB*", label: "Jana Small Finance Bank", enabled: true },
];

describe("Jana Small Finance Bank", () => {
  describe("prefilter", () => {
    it("passes JANA senders with transaction keywords", () => {
      const body = "Dear Customer, Your acct XX005 is credited with INR 8.00 on 13-Jun-26 from NPCI BHIM. UPI Ref no 103475395201 . JANA SFB";
      expect(prefilter("JM-JANABK-S", body, allow)).toBe(true);
    });

    it("rejects JANA senders with OTP-like messages", () => {
      const otp = "Your OTP for transaction at JANA SFB is 123456. Do not share this OTP.";
      expect(prefilter("JM-JANASFB-S", otp, allow)).toBe(false);
    });
  });

  describe("parsing rules", () => {
    it("parses a UPI credit message correctly", () => {
      const body = "Dear Customer, Your acct XX005 is credited with INR 8.00 on 13-Jun-26 from NPCI BHIM. UPI Ref no 103475395201 . JANA SFB";
      const { parsed, ruleId } = parse("JM-JANABK-S", body);
      expect(ruleId).toBe("jana-upi-credit-v1");
      expect(parsed.amount).toBe(8.00);
      expect(parsed.type).toBe("CREDIT");
      expect(parsed.accountLast4).toBe("005");
      expect(parsed.merchant).toBe("NPCI BHIM");
      expect(parsed.merchantNorm).toBe("NPCI");
      expect(parsed.ref).toBe("103475395201");
      expect(parsed.occurredAt).not.toBeNull();
    });

    it("parses a UPI debit message correctly", () => {
      const body = "Dear Customer, Your acct XX005 is debited with INR 8.00 on 13-Jun-26 to name@okaxis. UPI Ref no 103475395201 . JANA SFB";
      const { parsed, ruleId } = parse("JM-JANASFB-S", body);
      expect(ruleId).toBe("jana-upi-debit-v1");
      expect(parsed.amount).toBe(8.00);
      expect(parsed.type).toBe("DEBIT");
      expect(parsed.accountLast4).toBe("005");
      expect(parsed.merchant).toBe("NAME");
      expect(parsed.merchantNorm).toBe("NAME");
      expect(parsed.ref).toBe("103475395201");
      expect(parsed.occurredAt).not.toBeNull();
    });

    it("parses a UPI debit message without ref correctly", () => {
      const body = "Dear Customer, Your acct XX005 is debited with INR 150 on 13-Jun-26 to merchant@okicici. JANA SFB";
      const { parsed, ruleId } = parse("JM-JANASFB-S", body);
      expect(ruleId).toBe("jana-upi-debit-v1");
      expect(parsed.amount).toBe(150);
      expect(parsed.type).toBe("DEBIT");
      expect(parsed.accountLast4).toBe("005");
      expect(parsed.merchant).toBe("MERCHANT");
      expect(parsed.merchantNorm).toBe("MERCHANT");
      expect(parsed.ref).toBeNull();
      expect(parsed.occurredAt).not.toBeNull();
    });
  });
});

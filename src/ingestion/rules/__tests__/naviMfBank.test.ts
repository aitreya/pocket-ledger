/// <reference types="jest" />
import { parseMessage } from "@/ingestion/parser";
import { compileRule, type CompiledRule } from "@/ingestion/ruleEngine";
import { NAVI_MF_RULES } from "@/db/seedNaviMfBank";

const rules: CompiledRule[] = NAVI_MF_RULES.flatMap((r) => {
  const c = compileRule(r);
  return c ? [c] : [];
});

const parse = (sender: string, body: string) => parseMessage(sender, body, rules);

describe("Navi Mutual Fund", () => {
  it("parses a SIP purchase unit allotment update", () => {
    const body = 
      "Unit Allotment Update:\n" +
      "Your SIP purchase of Rs.499.98 in Navi Nifty Next 50 Index Fund DG has been\n" +
      "processed at applicable NAV. The units will be alloted in 1-2 working days.\n" +
      "For further queries, please visit the Navi app.\n" +
      "Team Navi Mutual Fund";
    
    const { parsed, ruleId } = parse("AD-NAVAMC-S", body);
    expect(ruleId).toBe("navimf-sip-purchase-v1");
    expect(parsed.amount).toBe(499.98);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.merchant).toBe("NAVI NIFTY NEXT 50 INDEX FUND DG");
    expect(parsed.accountLast4).toBeNull();
  });

  it("parses a SIP purchase with a comma amount and different fund name", () => {
    const body = 
      "Unit Allotment Update:\n" +
      "Your SIP purchase of Rs. 1,49,999.98 in Navi Large Cap Fund has been\n" +
      "processed at applicable NAV. The units will be alloted in 1-2 working days.\n" +
      "For further queries, please visit the Navi app.\n" +
      "Team Navi Mutual Fund";
    
    const { parsed, ruleId } = parse("VK-NAVAMC-T", body);
    expect(ruleId).toBe("navimf-sip-purchase-v1");
    expect(parsed.amount).toBe(149999.98);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.merchant).toBe("NAVI LARGE CAP FUND");
    expect(parsed.accountLast4).toBeNull();
  });
});

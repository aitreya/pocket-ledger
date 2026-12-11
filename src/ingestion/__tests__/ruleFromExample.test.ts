/// <reference types="jest" />
import { compileRule, runCompiledRule } from "@/ingestion/ruleEngine";
import {
  detectFields,
  draftFromExample,
  generateRuleBody,
  suggestSenderPattern,
} from "@/ingestion/ruleFromExample";

function ruleFrom(sender: string, body: string) {
  const d = draftFromExample(sender, body);
  const compiled = compileRule({
    id: "gen",
    label: "gen",
    senderPattern: d.senderPattern,
    bodyPattern: d.bodyPattern,
    typeMode: d.typeMode,
    dateFormats: d.dateFormats,
  });
  return { draft: d, compiled };
}

describe("ruleFromExample", () => {
  it("suggests a sender glob from a DLT header", () => {
    expect(suggestSenderPattern("AX-KOTAKB-S")).toBe("*KOTAKB");
    expect(suggestSenderPattern("JM-HDFCBK-S")).toBe("*HDFCBK");
  });

  it("generates a working rule from an HDFC card-spend sample", () => {
    const body =
      "Spent Rs.245.50 On HDFC Bank Card 4321 At ZOMATO On 2026-06-28:21:00:24.Not You?";
    const { compiled } = ruleFrom("JM-HDFCBK-S", body);
    expect(compiled).not.toBeNull();
    const parsed = runCompiledRule(compiled!, "JM-HDFCBK-S", body);
    expect(parsed?.amount).toBe(245.50);
    expect(parsed?.type).toBe("DEBIT");
    expect(parsed?.merchant).toBe("ZOMATO");
    expect(parsed?.accountLast4).toBe("4321");
    expect(parsed?.occurredAt).not.toBeNull();
  });

  it("handles a trailing merchant (ICICI) by anchoring on the following words", () => {
    const body =
      "INR 999.00 spent using ICICI Bank Card XX8642 on 28-Jun-26 on AMAZON PAY IN E. Avl Limit: INR 10,000";
    const { draft } = ruleFrom("JX-ICICIT-S", body);
    // detection should also pick the merchant after the second "on"
    draft.values.merchant = "AMAZON PAY IN E";
    const gen = generateRuleBody(body, draft.values);
    const compiled = compileRule({
      id: "g",
      label: "g",
      senderPattern: draft.senderPattern,
      bodyPattern: gen.bodyPattern,
      typeMode: "DEBIT",
      dateFormats: gen.dateFormats,
    });
    const parsed = runCompiledRule(compiled!, "JX-ICICIT-S", body);
    expect(parsed?.amount).toBe(999);
    expect(parsed?.accountLast4).toBe("8642");
    expect(parsed?.merchant).toBe("AMAZON PAY IN E");
  });

  it("detects fields from a UPI-style message", () => {
    const f = detectFields(
      "Rs. 308 sent from a/c xx2468 on 28-Jun-26 to Ramesh Gupta (UPI Ref: 6179)"
    );
    expect(f.amount).toBe("308");
    expect(f.last4).toBe("2468");
    expect(f.date).toBe("28-Jun-26");
    expect(f.merchant).toBe("Ramesh Gupta");
  });
});

describe("rule from an email example", () => {
  it("suggests the exact address and the EMAIL channel", () => {
    const d = draftFromExample(
      "HDFC Bank InstaAlerts <Alerts@HDFCBank.bank.in>",
      "Rs.250.00 is debited from your account ending 2222 towards VPA ******1234@upi (JOHN DOE) on 14-11-26."
    );
    expect(d.senderPattern).toBe("alerts@hdfcbank.bank.in");
    expect(d.channel).toBe("EMAIL");
  });

  it("keeps SMS samples on the SMS channel", () => {
    expect(draftFromExample("AX-KOTAKB-S", "Sent Rs.10 to X").channel).toBe("SMS");
    expect(suggestSenderPattern("AX-KOTAKB-S")).toBe("*KOTAKB");
  });
});

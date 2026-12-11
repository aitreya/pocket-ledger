/// <reference types="jest" />
import { parseMessage } from "@/ingestion/parser";
import { compileRule, type CompiledRule } from "@/ingestion/ruleEngine";
import { DOP_BANK_RULES } from "@/db/seedDopBank";

const rules: CompiledRule[] = DOP_BANK_RULES.flatMap((r) => {
  const c = compileRule(r);
  return c ? [c] : [];
});

const parse = (sender: string, body: string) => parseMessage(sender, body, rules);

describe("India Post (DOP) Bank Parser", () => {
  const sender = "TD-DOPBNK";

  it("parses an account-first debit transaction successfully", () => {
    const body =
      "Your Acc No. XXXXXX5678 has been debited with amount Rs. 1,000.00 on 07-07-2026. [TXN12345678]";
    const { parsed, ruleId } = parse(sender, body);
    expect(ruleId).toBe("dop-debit-acc-first-v1");
    expect(parsed.amount).toBe(1000);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.accountLast4).toBe("5678");
    expect(parsed.ref).toBe("TXN12345678");
    expect(parsed.occurredAt).not.toBeNull();
  });

  it("parses an account-first credit transaction successfully", () => {
    const body =
      "Your Account XXXXXX5678 has been credited with amount Rs. 500.00 on 07-07-2026. [TXN87654321]";
    const { parsed, ruleId } = parse(sender, body);
    expect(ruleId).toBe("dop-credit-acc-first-v1");
    expect(parsed.amount).toBe(500);
    expect(parsed.type).toBe("CREDIT");
    expect(parsed.accountLast4).toBe("5678");
    expect(parsed.ref).toBe("TXN87654321");
    expect(parsed.occurredAt).not.toBeNull();
  });

  it("parses an amount-first debit transaction successfully", () => {
    const body =
      "amount Rs. 1,000.00 debited from Account No. XXXXXX5678 on 07-07-2026. [TXN12345678]";
    const { parsed, ruleId } = parse(sender, body);
    expect(ruleId).toBe("dop-debit-amt-first-v1");
    expect(parsed.amount).toBe(1000);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.accountLast4).toBe("5678");
    expect(parsed.ref).toBe("TXN12345678");
    expect(parsed.occurredAt).not.toBeNull();
  });

  it("parses an amount-first credit transaction successfully", () => {
    const body =
      "amount Rs. 500.00 credited to Account XXXXXX5678 on 07-07-2026. [TXN87654321]";
    const { parsed, ruleId } = parse(sender, body);
    expect(ruleId).toBe("dop-credit-amt-first-v1");
    expect(parsed.amount).toBe(500);
    expect(parsed.type).toBe("CREDIT");
    expect(parsed.accountLast4).toBe("5678");
    expect(parsed.ref).toBe("TXN87654321");
    expect(parsed.occurredAt).not.toBeNull();
  });
});

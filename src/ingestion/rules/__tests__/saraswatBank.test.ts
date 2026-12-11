/// <reference types="jest" />
import { parseMessage } from "@/ingestion/parser";
import { compileRule, type CompiledRule } from "@/ingestion/ruleEngine";
import { SARASWAT_BANK_RULES } from "@/db/seedSaraswatBank";

const rules: CompiledRule[] = SARASWAT_BANK_RULES.flatMap((r) => {
  const c = compileRule(r);
  return c ? [c] : [];
});

const parse = (sender: string, body: string) => parseMessage(sender, body, rules);

describe("Saraswat Co-operative Bank Parser", () => {
  const sender = "AA-SARBNK-S";

  it("parses transaction with payee (towards) and ACH prefix", () => {
    const body =
      "Your A/c no. 013460 is credited with INR 115.50 on 13-10-2025 towards ACH Credit:GUJARAT GAS LIMITED. Current Bal is INR 941.23 CR  - Saraswat Bank";
    const { parsed, ruleId } = parse(sender, body);

    expect(ruleId).toBe("saraswat-towards-v1");
    expect(parsed.amount).toBe(115.5);
    expect(parsed.type).toBe("CREDIT");
    expect(parsed.merchant).toBe("GUJARAT GAS LIMITED");
    expect(parsed.accountLast4).toBe("3460");
    expect(parsed.occurredAt).not.toBeNull();
  });

  it("parses transaction with payee (towards) and normal payee name", () => {
    const body =
      "Dear Customer, Your account no. ending with 013460 is debited with Rs. 1,234.56 on 14-10-2025 towards D-MART. Current Bal is INR 8,000.00 DR. - Saraswat Bank";
    const { parsed, ruleId } = parse(sender, body);

    expect(ruleId).toBe("saraswat-towards-v1");
    expect(parsed.amount).toBe(1234.56);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.merchant).toBe("D-MART");
    expect(parsed.accountLast4).toBe("3460");
    expect(parsed.occurredAt).not.toBeNull();
  });

  it("parses Standing Instruction (SI) purpose", () => {
    const body =
      "Dear Customer, Your account no. ending with 013460 is debited with INR 10,000.00 on 25-09-2025  for S.I. Current Bal is INR 8,256.97CR. - Saraswat Bank";
    const { parsed, ruleId } = parse(sender, body);

    expect(ruleId).toBe("saraswat-purpose-si-v1");
    expect(parsed.amount).toBe(10000);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.merchant).toBe("Standing Instruction");
    expect(parsed.accountLast4).toBe("3460");
  });

  it("parses NEFT purpose", () => {
    const body =
      "Your A/c no. 123456 is debited with Rs. 5432.10 on 05-07-2026 for NEFT. Current Bal is Rs. 1,000.00 - Saraswat Bank";
    const { parsed, ruleId } = parse(sender, body);

    expect(ruleId).toBe("saraswat-purpose-neft-v1");
    expect(parsed.amount).toBe(5432.1);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.merchant).toBe("NEFT Transfer");
    expect(parsed.accountLast4).toBe("3456");
  });

  it("parses RTGS purpose", () => {
    const body =
      "Your A/c no. 123456 is credited with INR 2,00,000.00 on 05-07-2026 for RTGS. Current Bal is INR 5,00,000.00 CR - Saraswat Bank";
    const { parsed, ruleId } = parse(sender, body);

    expect(ruleId).toBe("saraswat-purpose-rtgs-v1");
    expect(parsed.amount).toBe(200000);
    expect(parsed.type).toBe("CREDIT");
    expect(parsed.merchant).toBe("RTGS Transfer");
    expect(parsed.accountLast4).toBe("3456");
  });

  it("parses IMPS purpose", () => {
    const body =
      "Your A/c no. 123456 is debited with INR 1,500.00 on 05-07-2026 for IMPS. Current Bal is INR 3,000.00 DR - Saraswat Bank";
    const { parsed, ruleId } = parse(sender, body);

    expect(ruleId).toBe("saraswat-purpose-imps-v1");
    expect(parsed.amount).toBe(1500);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.merchant).toBe("IMPS Transfer");
    expect(parsed.accountLast4).toBe("3456");
  });

  it("parses generic uppercase purpose", () => {
    const body =
      "Your A/c no. 123456 is debited with INR 250.00 on 05-07-2026 for FEES. Current Bal is INR 250.00 DR - Saraswat Bank";
    const { parsed, ruleId } = parse(sender, body);

    expect(ruleId).toBe("saraswat-purpose-generic-v1");
    expect(parsed.amount).toBe(250);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.merchant).toBe("FEES");
    expect(parsed.accountLast4).toBe("3456");
  });

  it("parses ATM withdrawal from debited format", () => {
    const body =
      "Your A/c no. 013460 is debited with INR 5,000.00 on 25-09-2025 withdrawn from ATM. Current Bal is INR 3,256.97CR. - Saraswat Bank";
    const { parsed, ruleId } = parse(sender, body);

    expect(ruleId).toBe("saraswat-atm-withdrawal-v1");
    expect(parsed.amount).toBe(5000);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.merchant).toBe("ATM Withdrawal");
    expect(parsed.accountLast4).toBe("3460");
  });

  it("parses standalone withdrawn format", () => {
    const body =
      "INR 2,000.00 withdrawn from A/c 123456 on 06-07-2026";
    const { parsed, ruleId } = parse(sender, body);

    expect(ruleId).toBe("saraswat-withdrawn-v1");
    expect(parsed.amount).toBe(2000);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.merchant).toBe("ATM Withdrawal");
    expect(parsed.accountLast4).toBe("3456");
  });
});

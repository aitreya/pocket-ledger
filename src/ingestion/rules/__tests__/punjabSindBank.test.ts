/// <reference types="jest" />
import { compileRule, type CompiledRule } from "@/ingestion/ruleEngine";
import { parseMessage } from "@/ingestion/parser";
import { PUNJAB_SIND_BANK_RULES } from "@/db/seedpunjabSindBank";

const rules: CompiledRule[] = PUNJAB_SIND_BANK_RULES.flatMap((r) => {
  const c = compileRule(r);
  return c ? [c] : [];
});

const parse = (sender: string, body: string) => parseMessage(sender, body, rules);

describe("Punjab and Sind Bank parser", () => {
  it("parses UPI debit transaction correctly", () => {
    const body =
      "A/c No **1234 Debited with Rs 1,500.00--UPI/DR/612345678901/Zomato/PSB/1234/O (CLR BAL 45,000.00CR)(28-06-2026 15:30:22)-Punjab&Sind Bank";
    const { parsed, ruleId } = parse("AD-PSBANK", body);
    expect(ruleId).toBe("punjabsind-upi-debit-v1");
    expect(parsed.amount).toBe(1500);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.merchant).toBe("ZOMATO");
    expect(parsed.accountLast4).toBe("1234");
    expect(parsed.ref).toBe("612345678901");
    expect(parsed.occurredAt).not.toBeNull();
  });

  it("parses UPI credit transaction correctly", () => {
    const body =
      "A/c No **5678 Credited with Rs 250.50--UPI/CR/612345678902/John Doe/SBI/5678/I (CLR BAL 12,300.00CR)(29-06-2026 10:15:00)-Punjab & Sind Bank";
    const { parsed, ruleId } = parse("AD-PUNJAB&SIND", body);
    expect(ruleId).toBe("punjabsind-upi-credit-v1");
    expect(parsed.amount).toBe(250.5);
    expect(parsed.type).toBe("CREDIT");
    expect(parsed.merchant).toBe("JOHN DOE");
    expect(parsed.accountLast4).toBe("5678");
    expect(parsed.ref).toBe("612345678902");
    expect(parsed.occurredAt).not.toBeNull();
  });

  it("parses NEFT debit transaction correctly", () => {
    const body =
      "A/c No **1234 Debited with Rs 5,000.00--NEFT/N123456789/ABC CORP (CLR BAL 40,000.00CR)(28-06-2026 16:45:10)-Punjab&Sind Bank";
    const { parsed, ruleId } = parse("AD-PSBANK", body);
    expect(ruleId).toBe("punjabsind-neft-debit-v1");
    expect(parsed.amount).toBe(5000);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.merchant).toBe("ABC CORP");
    expect(parsed.accountLast4).toBe("1234");
    expect(parsed.ref).toBe("N123456789");
    expect(parsed.occurredAt).not.toBeNull();
  });

  it("parses NEFT credit transaction correctly", () => {
    const body =
      "A/c No **5678 Credited with Rs 10,000.00--NEFT/N987654321/XYZ LTD (CLR BAL 22,300.00CR)(29-06-2026 11:20:00)-Punjab&Sind Bank";
    const { parsed, ruleId } = parse("AD-PUNJAB & SIND", body);
    expect(ruleId).toBe("punjabsind-neft-credit-v1");
    expect(parsed.amount).toBe(10000);
    expect(parsed.type).toBe("CREDIT");
    expect(parsed.merchant).toBe("XYZ LTD");
    expect(parsed.accountLast4).toBe("5678");
    expect(parsed.ref).toBe("N987654321");
    expect(parsed.occurredAt).not.toBeNull();
  });

  it("parses Cheque debit transaction correctly", () => {
    const body =
      "A/c No **1234 Debited with Rs 12,000--Debit of 654321 (CLR BAL 28,000.00CR)(28-06-2026 12:00:00)-Punjab & Sind Bank";
    const { parsed, ruleId } = parse("AD-PSBANK", body);
    expect(ruleId).toBe("punjabsind-cheque-debit-v1");
    expect(parsed.amount).toBe(12000);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.merchant).toBe("Cheque Debit");
    expect(parsed.accountLast4).toBe("1234");
    expect(parsed.ref).toBe("654321");
    expect(parsed.occurredAt).not.toBeNull();
  });

  it("parses Cheque credit transaction correctly", () => {
    const body =
      "A/c No **5678 Credited with Rs 8,500--Credit of 123456 (CLR BAL 30,800.00CR)(29-06-2026 09:00:00)-Punjab&Sind Bank";
    const { parsed, ruleId } = parse("AD-PSBANK", body);
    expect(ruleId).toBe("punjabsind-cheque-credit-v1");
    expect(parsed.amount).toBe(8500);
    expect(parsed.type).toBe("CREDIT");
    expect(parsed.merchant).toBe("Cheque Credit");
    expect(parsed.accountLast4).toBe("5678");
    expect(parsed.ref).toBe("123456");
    expect(parsed.occurredAt).not.toBeNull();
  });

  it("parses PSB Ref debit transaction correctly", () => {
    const body =
      "A/c No **1234 Debited with Rs 1,000.00--PSB12345678901 transfer (CLR BAL 27,000.00CR)(28-06-2026 17:00:00)-Punjab&Sind Bank";
    const { parsed, ruleId } = parse("AD-PSBANK", body);
    expect(ruleId).toBe("punjabsind-psb-debit-v1");
    expect(parsed.amount).toBe(1000);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.merchant).toBe("TRANSFER");
    expect(parsed.accountLast4).toBe("1234");
    expect(parsed.ref).toBe("PSB12345678901");
    expect(parsed.occurredAt).not.toBeNull();
  });

  it("parses Generic debit transaction correctly", () => {
    const body =
      "A/c No **1234 Debited with Rs 500.00--Annual Charges (CLR BAL 26,500.00CR)(28-06-2026 18:00:00)-Punjab&Sind Bank";
    const { parsed, ruleId } = parse("AD-PSBANK", body);
    expect(ruleId).toBe("punjabsind-generic-debit-v1");
    expect(parsed.amount).toBe(500);
    expect(parsed.type).toBe("DEBIT");
    expect(parsed.merchant).toBe("ANNUAL CHARGES");
    expect(parsed.accountLast4).toBe("1234");
    expect(parsed.occurredAt).not.toBeNull();
  });
});

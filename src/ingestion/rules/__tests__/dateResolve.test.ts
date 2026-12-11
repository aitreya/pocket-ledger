/// <reference types="jest" />
import { format } from "date-fns";
import {
  isAmbiguousHalfDay,
  resolveHalfDay,
  tryDateDetailed,
} from "@/ingestion/rules/normalize";
import { compileRule, type CompiledRule } from "@/ingestion/ruleEngine";
import { parseMessage } from "@/ingestion/parser";

const fmt = (ts: number | null) => (ts == null ? null : format(new Date(ts), "yyyy-MM-dd HH:mm:ss"));

describe("catalog §4 date formats", () => {
  it.each([
    ["05 Dec, 2026 at 20:41:10", "dd MMM, yyyy 'at' HH:mm:ss", "2026-12-05 20:41:10"],
    ["06-07-2026 17:49:48", "dd-MM-yyyy HH:mm:ss", "2026-07-06 17:49:48"],
    ["14-11-26", "dd-MM-yy", "2026-11-14 00:00:00"],
    ["01-Dec-2026", "dd-MMM-yyyy", "2026-12-01 00:00:00"],
    ["10/12/26 at 17:12:50", "dd/MM/yy 'at' HH:mm:ss", "2026-12-10 17:12:50"],
    ["08-Dec-26", "dd-MMM-yy", "2026-12-08 00:00:00"],
    ["02/12/2026", "dd/MM/yyyy", "2026-12-02 00:00:00"],
    ["Nov 26, 2026 at 01:02:04", "MMM dd, yyyy 'at' hh:mm:ss", "2026-11-26 01:02:04"],
    ["June 04, 2026", "MMMM dd, yyyy", "2026-06-04 00:00:00"],
    ["June      04, 2026", "MMMM dd, yyyy", "2026-06-04 00:00:00"],
    ["09-12-2026 at 09:33:46 pm", "dd-MM-yyyy 'at' hh:mm:ss a", "2026-12-09 21:33:46"],
  ])("%s with %s", (raw, f, expected) => {
    const hit = tryDateDetailed(raw, [f]);
    expect(hit?.format).toBe(f);
    expect(fmt(hit?.ts ?? null)).toBe(expected);
  });
});

describe("isAmbiguousHalfDay", () => {
  it.each([
    ["MMM dd, yyyy 'at' hh:mm:ss", true],
    ["dd-MM-yyyy 'at' hh:mm:ss a", false],
    ["dd MMM, yyyy 'at' HH:mm:ss", false],
    ["dd-MM-yy", false],
    // The 'h' and 'a' inside quoted literals don't count.
    ["dd-MM-yy 'hrs' HH:mm", false],
  ])("%s → %s", (f, expected) => {
    expect(isAmbiguousHalfDay(f)).toBe(expected);
  });
});

describe("resolveHalfDay", () => {
  const at = (s: string) => new Date(s).getTime();

  it("picks PM when the AM reading is 12 h before the email", () => {
    expect(fmt(resolveHalfDay(at("2026-11-26T01:02:04"), at("2026-11-26T13:02:13")))).toBe("2026-11-26 13:02:04");
  });

  it("keeps AM for a morning email", () => {
    expect(fmt(resolveHalfDay(at("2026-11-26T09:15:00"), at("2026-11-26T09:16:00")))).toBe("2026-11-26 09:15:00");
  });

  it("tolerates a little clock skew", () => {
    expect(fmt(resolveHalfDay(at("2026-11-26T01:02:04"), at("2026-11-26T12:58:00")))).toBe("2026-11-26 13:02:04");
  });

  it("reads 12:xx as just after noon when the email came later", () => {
    expect(fmt(resolveHalfDay(at("2026-11-26T00:30:00"), at("2026-11-26T12:31:00")))).toBe("2026-11-26 12:30:00");
  });
});

describe("12-hour times in a rule", () => {
  // Same shape as ICICI I1 (catalog §2.4).
  const rule = compileRule({
    id: "icici-test",
    label: "ICICI test",
    senderPattern: null,
    bodyPattern: String.raw`INR (?<amount>[\d,]+(?:\.\d+)?) on (?<date>[A-Za-z]{3} \d{2}, \d{4} at \d{2}:\d{2}:\d{2})`,
    typeMode: "DEBIT",
    dateFormats: ["MMM dd, yyyy 'at' hh:mm:ss"],
    channel: "EMAIL",
  }) as CompiledRule;
  const body = (t: string) => `a transaction of INR 349.00 on ${t}. Info: X.`;

  it.each([
    // Real ICICI emails: printed time → email Date header (IST) → expected.
    ["Nov 26, 2026 at 01:02:04", "2026-11-26T13:02:13", "2026-11-26 13:02:04"],
    ["Sep 30, 2025 at 09:49:49", "2025-09-30T21:50:11", "2025-09-30 21:49:49"],
    ["Jun 07, 2025 at 06:17:52", "2025-06-07T18:18:09", "2025-06-07 18:17:52"],
    ["Jun 07, 2025 at 06:17:52", "2025-06-07T06:18:30", "2025-06-07 06:17:52"],
  ])("%s received %s → %s", (printed, received, expected) => {
    const { parsed } = parseMessage("credit_cards@icici.bank.in", body(printed), [rule], {
      channel: "EMAIL",
      receivedAt: new Date(received).getTime(),
    });
    expect(fmt(parsed.occurredAt)).toBe(expected);
  });

  it("leaves the AM reading when no received time is known", () => {
    const { parsed } = parseMessage("x", body("Sep 30, 2025 at 09:49:49"), [rule], { channel: "EMAIL" });
    expect(fmt(parsed.occurredAt)).toBe("2025-09-30 09:49:49");
  });
});

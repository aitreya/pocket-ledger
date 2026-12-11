/// <reference types="jest" />
import { prefilter, prefilterMessage, senderAllowed } from "@/ingestion/prefilter";
import type { SenderAllowEntry } from "@/types";
import { EMAIL_SENDER_SEEDS } from "@/db/seedEmailSenders";
import { allFixtures } from "../email/__tests__/fixtures";

const entry = (pattern: string, channel: SenderAllowEntry["channel"]): SenderAllowEntry => ({
  id: pattern,
  pattern,
  label: null,
  enabled: true,
  channel,
});

/** The seeded transaction senders (email-templates.md §1), as the app inserts them. */
const EMAIL_ALLOW: SenderAllowEntry[] = EMAIL_SENDER_SEEDS.map((s) => entry(s.pattern, "EMAIL"));
const SMS_ALLOW: SenderAllowEntry[] = [entry("*HDFCBK", "SMS")];

/** Look-alikes (NEG-*) and the transfer templates: never become transactions. */
const isRejected = (template: string) =>
  template.startsWith("NEG-") || ["S5", "S6", "I3"].includes(template);

const fixtures = allFixtures();
const asEmail = (f: (typeof fixtures)[number]) => ({
  sender: f.sender,
  subject: f.subject,
  body: f.text,
  channel: "EMAIL" as const,
});

describe("email prefilter on the fixtures", () => {
  it.each(fixtures.filter((f) => !isRejected(f.template)).map((f) => [f.file, f]))(
    "keeps %s",
    (_file, f) => {
      expect(prefilterMessage(asEmail(f), EMAIL_ALLOW)).toBe(true);
    }
  );

  it.each(fixtures.filter((f) => isRejected(f.template)).map((f) => [f.file, f]))(
    "rejects %s",
    (_file, f) => {
      expect(prefilterMessage(asEmail(f), EMAIL_ALLOW)).toBe(false);
    }
  );

  it("keeps 18 fixtures (17 templates, I1u is a variant of I1) and rejects 8", () => {
    const kept = fixtures.filter((f) => prefilterMessage(asEmail(f), EMAIL_ALLOW));
    expect(kept).toHaveLength(18);
  });
});

describe("email sender matching", () => {
  const body = "Rs.250.00 is debited from your account ending 2222.";

  it("matches the whole address, case-insensitively", () => {
    expect(senderAllowed("Alerts@HDFCBank.bank.in", EMAIL_ALLOW, "EMAIL")).toBe(true);
  });

  it.each([
    "alerts@hdfcbank.bank.in.evil.example",
    "xalerts@hdfcbank.bank.in",
    "information@hdfcbank.bank.in",
    "noreply@bankofbaroda.bank.in", // marketing (no hyphen)
    "cards@icici.bank.in",
  ])("rejects %s", (sender) => {
    expect(prefilterMessage({ sender, body, channel: "EMAIL" }, EMAIL_ALLOW)).toBe(false);
  });

  it("supports a domain glob", () => {
    const allow = [entry("*@yes.bank.in", "EMAIL")];
    expect(senderAllowed("alerts@yes.bank.in", allow, "EMAIL")).toBe(true);
    expect(senderAllowed("alerts@yes.bank.in.evil.example", allow, "EMAIL")).toBe(false);
  });

  it("never lets an SMS entry admit an email, or an email entry admit an SMS", () => {
    expect(senderAllowed("alerts@hdfcbank.bank.in", [entry("*HDFC*", "SMS")], "EMAIL")).toBe(false);
    expect(senderAllowed("AD-HDFCBK", [entry("*HDFCBK", "EMAIL")], "SMS")).toBe(false);
  });

  it("treats entries with no channel as SMS", () => {
    const legacy: SenderAllowEntry = { id: "x", pattern: "*HDFCBK", label: null, enabled: true };
    expect(senderAllowed("AD-HDFCBK", [legacy])).toBe(true);
    expect(senderAllowed("alerts@hdfcbk", [legacy], "EMAIL")).toBe(false);
  });

  it("skips disabled entries", () => {
    const off = { ...entry("alerts@yes.bank.in", "EMAIL"), enabled: false };
    expect(senderAllowed("alerts@yes.bank.in", [off], "EMAIL")).toBe(false);
  });
});

describe("email negatives", () => {
  const ok = (subject: string, body: string) =>
    prefilterMessage({ sender: "alerts@hdfcbank.bank.in", subject, body, channel: "EMAIL" }, EMAIL_ALLOW);

  it("checks the subject too", () => {
    expect(ok("Your November slice bank statement is here", "Rs. 10 interest earned")).toBe(false);
    expect(ok("Payment of INR 2,000.00 received on your ICICI Bank Credit Card XX7777", "Rs. 2,000.00")).toBe(false);
  });

  it("is not tripped by footer phrases that sink SMS", () => {
    const footer =
      "Rs.250.00 is debited from your account ending 2222. Never share your OTP. Please do not share your PIN. This link will expire.";
    expect(ok("A payment was made", footer)).toBe(true);
    // …while the SMS list would reject the same text.
    expect(prefilter("AD-HDFCBK", footer, SMS_ALLOW)).toBe(false);
  });

  it("strips a zero-width joiner hiding inside a phrase", () => {
    expect(ok("x", "You've successfully transferred ₹1,\u200C000 from your Rainy Day atom to your slice xx4444 savings account.")).toBe(false);
  });
});

describe("SMS prefilter is unchanged", () => {
  it("still rejects OTPs and accepts debits", () => {
    expect(prefilter("JM-HDFCBK-S", "123456 is your OTP for txn of Rs 100", SMS_ALLOW)).toBe(false);
    expect(prefilter("AD-HDFCBK-S", "Sent Rs.100.00 From HDFC Bank A/C *1234 To X", SMS_ALLOW)).toBe(true);
  });
});

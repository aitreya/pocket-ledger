/// <reference types="jest" />
import {
  decideMatch,
  fillParsedGaps,
  normalizeRef,
  senderKey,
  type MatchCandidate,
  type MatchSubject,
} from "@/ingestion/matchExisting";

const T0 = new Date("2026-12-08T11:00:00").getTime();
const MIN = 60 * 1000;

const bankSms = { channel: "SMS" as const, sender: "VM-HDFCBK" };
const upiAppSms = { channel: "SMS" as const, sender: "AD-PAYTMB-S" };
const hdfcMail = { channel: "EMAIL" as const, sender: "alerts@hdfcbank.bank.in" };

function subject(over: Partial<MatchSubject> = {}): MatchSubject {
  return {
    ...hdfcMail,
    amount: 250,
    type: "DEBIT",
    time: T0,
    last4: "2222",
    ref: null,
    upiId: null,
    merchantNorm: null,
    ...over,
  };
}

function cand(over: Partial<MatchCandidate> & { id: string }): MatchCandidate {
  return {
    kind: "tx",
    amount: 250,
    type: "DEBIT",
    time: T0,
    channel: "SMS",
    last4: "2222",
    ref: null,
    upiId: null,
    merchantNorm: null,
    seen: [bankSms],
    ...over,
  };
}

describe("reference match", () => {
  it("matches the same ref regardless of time window and last4 gaps", () => {
    const d = decideMatch(
      subject({ ref: "100000000005", time: T0 + 6 * 60 * MIN, last4: null }),
      [cand({ id: "t1", ref: "100000000005" })]
    );
    expect(d).toEqual({ kind: "tx", id: "t1", by: "ref" });
  });

  it("normalizes refs before comparing", () => {
    expect(normalizeRef("1000-0000-0005")).toBe("100000000005");
    expect(normalizeRef("barbt26300000001")).toBe("BARBT26300000001");
    expect(normalizeRef("12345")).toBeNull();
    const d = decideMatch(subject({ ref: "1000 0000 0005" }), [cand({ id: "t1", ref: "100000000005" })]);
    expect(d.kind).toBe("tx");
  });

  it("prefers a committed transaction over a pending message", () => {
    const d = decideMatch(subject({ ref: "100000000005" }), [
      cand({ id: "m1", kind: "msg", ref: "100000000005" }),
      cand({ id: "t1", ref: "100000000005", time: T0 + 20 * MIN }),
    ]);
    expect(d).toEqual({ kind: "tx", id: "t1", by: "ref" });
  });

  it("needs the same amount and type", () => {
    expect(decideMatch(subject({ ref: "100000000005", amount: 251 }), [cand({ id: "t1", ref: "100000000005" })]).kind).toBe("none");
    // A refund quoting the original payment's ref is a separate (CREDIT) entry.
    expect(decideMatch(subject({ ref: "100000000005", type: "CREDIT" }), [cand({ id: "t1", ref: "100000000005" })]).kind).toBe("none");
  });

  it("ignores refs older than three days", () => {
    const d = decideMatch(subject({ ref: "100000000005", time: T0 + 4 * 24 * 60 * MIN }), [
      cand({ id: "t1", ref: "100000000005" }),
    ]);
    expect(d.kind).toBe("none");
  });
});

describe("fuzzy match", () => {
  it("matches an email to the bank SMS within 30 minutes", () => {
    expect(decideMatch(subject({ time: T0 + 25 * MIN }), [cand({ id: "t1" })])).toEqual({
      kind: "tx",
      id: "t1",
      by: "fuzzy",
    });
  });

  it("does not match an email 31 minutes away", () => {
    expect(decideMatch(subject({ time: T0 + 31 * MIN }), [cand({ id: "t1" })]).kind).toBe("none");
  });

  it("uses 90 s between SMS and a notification", () => {
    const note = subject({ channel: "NOTIFICATION", sender: "com.example.upi", last4: null });
    expect(decideMatch({ ...note, time: T0 + 80 * 1000 }, [cand({ id: "t1" })]).kind).toBe("tx");
    expect(decideMatch({ ...note, time: T0 + 100 * 1000 }, [cand({ id: "t1" })]).kind).toBe("none");
  });

  it("uses the email window when the candidate came from an email", () => {
    const sms = subject({ ...bankSms, time: T0 + 20 * MIN });
    expect(decideMatch(sms, [cand({ id: "m1", kind: "msg", channel: "EMAIL", seen: [hdfcMail] })]).kind).toBe("msg");
  });

  it("treats a missing last4 as compatible, a different one as a different account", () => {
    expect(decideMatch(subject({ last4: null }), [cand({ id: "t1" })]).kind).toBe("tx");
    expect(decideMatch(subject({ last4: "9999" }), [cand({ id: "t1" })]).kind).toBe("none");
  });

  it("rejects conflicting refs and conflicting real UPI IDs", () => {
    expect(decideMatch(subject({ ref: "100000000005" }), [cand({ id: "t1", ref: "100000000009" })]).kind).toBe("none");
    expect(decideMatch(subject({ upiId: "a@ybl" }), [cand({ id: "t1", upiId: "b@ybl" })]).kind).toBe("none");
  });

  it("accepts a ref on only one side", () => {
    expect(decideMatch(subject({ ref: "100000000005" }), [cand({ id: "t1" })]).kind).toBe("tx");
  });

  it("needs the same amount and type", () => {
    expect(decideMatch(subject({ amount: 250.5 }), [cand({ id: "t1" })]).kind).toBe("none");
    expect(decideMatch(subject({ type: "CREDIT" }), [cand({ id: "t1" })]).kind).toBe("none");
  });
});

describe("same channel", () => {
  it("never merges two emails without a reference", () => {
    // First ₹20 tea is pending from the email; the second email must not fold into it.
    const first = cand({ id: "m1", kind: "msg", amount: 20, channel: "EMAIL", seen: [hdfcMail] });
    expect(decideMatch(subject({ amount: 20, time: T0 + 10 * MIN }), [first]).kind).toBe("none");
  });

  it("won't fold an email into a payment that already has an email", () => {
    const merged = cand({ id: "t1", seen: [bankSms, hdfcMail] });
    expect(decideMatch(subject({ time: T0 + 5 * MIN }), [merged]).kind).toBe("none");
  });

  it("merges the bank SMS and a UPI app's SMS within 90 s", () => {
    const fromUpiApp = subject({ ...upiAppSms, last4: null });
    expect(decideMatch({ ...fromUpiApp, time: T0 + 80 * 1000 }, [cand({ id: "t1" })]).kind).toBe("tx");
    expect(decideMatch({ ...fromUpiApp, time: T0 + 100 * 1000 }, [cand({ id: "t1" })]).kind).toBe("none");
  });

  it("keeps two same-amount SMS from one sender apart, even when route prefixes differ", () => {
    const again = subject({ channel: "SMS", sender: "JM-HDFCBK-S", time: T0 + 30 * 1000 });
    expect(decideMatch(again, [cand({ id: "t1" })]).kind).toBe("none");
  });

  it("won't add a second UPI-app SMS to a payment that already has one", () => {
    const merged = cand({ id: "t1", seen: [bankSms, upiAppSms] });
    expect(decideMatch(subject({ ...upiAppSms, last4: null, time: T0 + 20 * 1000 }), [merged]).kind).toBe("none");
  });

  it("merges same-channel messages that carry the same reference", () => {
    const sameSender = subject({ ...bankSms, ref: "100000000005", time: T0 + 10 * MIN });
    expect(decideMatch(sameSender, [cand({ id: "t1", ref: "100000000005" })])).toEqual({
      kind: "tx",
      id: "t1",
      by: "ref",
    });
    const resentEmail = cand({ id: "t2", ref: "100000000006", channel: "EMAIL", seen: [hdfcMail] });
    expect(decideMatch(subject({ ref: "100000000006" }), [resentEmail]).kind).toBe("tx");
  });

  it("normalizes sender keys", () => {
    expect(senderKey("SMS", "VM-HDFCBK")).toBe(senderKey("SMS", "jm-hdfcbk-s"));
    expect(senderKey("EMAIL", "Alerts@HDFCBank.bank.in")).toBe(senderKey("EMAIL", "alerts@hdfcbank.bank.in"));
    expect(senderKey("EMAIL", "x")).not.toBe(senderKey("SMS", "x"));
  });
});

describe("several candidates", () => {
  it("prefers the one with a confirmed same account", () => {
    const d = decideMatch(subject(), [cand({ id: "t1", last4: null }), cand({ id: "t2", last4: "2222" })]);
    expect(d).toEqual({ kind: "tx", id: "t2", by: "fuzzy" });
  });

  it("then prefers the same payee", () => {
    const d = decideMatch(subject({ merchantNorm: "SWIGGY" }), [
      cand({ id: "t1", merchantNorm: "ZOMATO" }),
      cand({ id: "t2", merchantNorm: "SWIGGY" }),
    ]);
    expect(d).toEqual({ kind: "tx", id: "t2", by: "fuzzy" });
  });

  it("is ambiguous when nothing tells them apart, closest first", () => {
    const d = decideMatch(subject({ time: T0 + 5 * MIN }), [
      cand({ id: "t1", time: T0 - 10 * MIN }),
      cand({ id: "m2", kind: "msg", time: T0 + 6 * MIN, channel: "SMS", seen: [upiAppSms] }),
    ]);
    expect(d).toEqual({ kind: "ambiguous", ids: ["m2", "t1"] });
  });

  it("returns none when there are no candidates", () => {
    expect(decideMatch(subject(), [])).toEqual({ kind: "none" });
  });
});

describe("fillParsedGaps", () => {
  const base = {
    amount: 250,
    type: "DEBIT" as const,
    merchant: null,
    merchantNorm: null,
    upiId: null,
    upiClass: null,
    accountLast4: "2222",
    ref: null,
    occurredAt: null,
  };

  it("fills only what the primary lacks", () => {
    const merged = fillParsedGaps(base, {
      ...base,
      merchant: "JOHN DOE",
      merchantNorm: "JOHN DOE",
      accountLast4: "9999",
      ref: "100000000005",
      occurredAt: 123,
    });
    expect(merged).toEqual({
      ...base,
      merchant: "JOHN DOE",
      merchantNorm: "JOHN DOE",
      ref: "100000000005",
      occurredAt: 123,
    });
  });

  it("moves a UPI ID together with its class", () => {
    const merged = fillParsedGaps(base, { ...base, upiId: "swiggy@icici", upiClass: "BUSINESS" });
    expect(merged?.upiId).toBe("swiggy@icici");
    expect(merged?.upiClass).toBe("BUSINESS");
  });

  it("never overwrites an existing merchant", () => {
    const primary = { ...base, merchant: "SWIGGY", merchantNorm: "SWIGGY" };
    expect(fillParsedGaps(primary, { ...base, merchant: "RAZ*SWIGGY", merchantNorm: "SWIGGY" })).toBeNull();
  });

  it("returns null when nothing changes", () => {
    expect(fillParsedGaps(base, base)).toBeNull();
  });
});

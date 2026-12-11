/// <reference types="jest" />
import { accountDisplayName, deriveBank } from "@/lib/account";
import type { SenderAllowEntry } from "@/types";

const allow: SenderAllowEntry[] = [
  { id: "1", pattern: "*HDFCBK", label: "HDFC Bank", enabled: true },
  { id: "2", pattern: "*ICICIB", label: "ICICI Bank", enabled: true },
  { id: "3", pattern: "*ICICIT", label: "ICICI Bank", enabled: true },
  { id: "4", pattern: "*SLCBNK", label: "slice", enabled: true },
  { id: "5", pattern: "*NOLABEL", label: null, enabled: true },
];

describe("deriveBank", () => {
  it("resolves the bank from the matching allowlist label", () => {
    expect(deriveBank("VM-HDFCBK", allow)).toBe("HDFC Bank");
    expect(deriveBank("JX-ICICIT-S", allow)).toBe("ICICI Bank");
    expect(deriveBank("VK-SLCBNK-S", allow)).toBe("slice");
  });

  it("collapses different senders of the same bank to one label", () => {
    expect(deriveBank("VM-HDFCBK", allow)).toBe(deriveBank("JM-HDFCBK-S", allow));
    // ICICIB and ICICIT both label as ICICI Bank
    expect(deriveBank("AD-ICICIB", allow)).toBe(deriveBank("JX-ICICIT-S", allow));
  });

  it("falls back to the longest uppercase token when no label matches", () => {
    expect(deriveBank("AX-KOTAKB-S", allow)).toBe("KOTAKB");
    expect(deriveBank("VM-NOLABEL", allow)).toBe("NOLABEL");
  });
});

describe("accountDisplayName", () => {
  it("prefers a nickname, else bank + last4", () => {
    expect(accountDisplayName({ bank: "HDFC Bank", last4: "4321", label: null })).toBe(
      "HDFC Bank ••4321"
    );
    expect(
      accountDisplayName({ bank: "HDFC Bank", last4: "4321", label: "Salary" })
    ).toBe("Salary");
  });
});

describe("deriveBank for email", () => {
  const withEmail: SenderAllowEntry[] = [
    ...allow,
    { id: "e1", pattern: "alerts@hdfcbank.bank.in", label: "HDFC Bank", enabled: true, channel: "EMAIL" },
    { id: "e2", pattern: "*@slice.bank.in", label: "slice", enabled: true, channel: "EMAIL" },
  ];

  it("uses the email entry's label, so SMS and email share one account", () => {
    expect(deriveBank("alerts@hdfcbank.bank.in", withEmail, "EMAIL")).toBe(
      deriveBank("VM-HDFCBK", withEmail)
    );
    expect(deriveBank("noreply@slice.bank.in", withEmail, "EMAIL")).toBe("slice");
  });

  it("ignores SMS entries for email and matches the whole address", () => {
    expect(deriveBank("alerts@hdfcbank.bank.in.evil.example", withEmail, "EMAIL")).toBe("HDFCBANK");
  });

  it("falls back to the first label of the domain", () => {
    expect(deriveBank("alerts@yes.bank.in", withEmail, "EMAIL")).toBe("YES");
    expect(deriveBank("credit_cards@icici.bank.in", withEmail, "EMAIL")).toBe("ICICI");
  });

  it("ignores email entries for SMS", () => {
    const onlyEmail: SenderAllowEntry[] = [
      { id: "e", pattern: "*HDFCBK*", label: "Wrong", enabled: true, channel: "EMAIL" },
    ];
    expect(deriveBank("VM-HDFCBK", onlyEmail)).toBe("HDFCBK");
  });
});

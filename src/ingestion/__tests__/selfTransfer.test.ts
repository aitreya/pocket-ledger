import { parsedFromMessage } from "@/dao/rawMessages";
import { normalizeMerchantName } from "@/ingestion/rules/normalize";
import { isSelfTransfer, nameKey } from "@/ingestion/selfTransfer";
import type { RawMessage } from "@/types";

jest.mock("@/db/client", () => ({ getDb: async () => null }));

describe("normalizeMerchantName — people keyed by full name", () => {
  it("keeps a name ending in a known surname whole", () => {
    expect(normalizeMerchantName("AKASH VERMA")).toBe("AKASH VERMA");
    expect(normalizeMerchantName("Rajesh Yadav")).toBe("RAJESH YADAV");
    expect(normalizeMerchantName("AKASH KUMAR SINGH")).toBe("AKASH KUMAR SINGH");
  });

  it("tells apart people who share a first name", () => {
    expect(normalizeMerchantName("AKASH VERMA")).not.toBe(normalizeMerchantName("AKASH SHARMA"));
  });

  it("drops a personal title instead of keying on it", () => {
    expect(normalizeMerchantName("MRS SHANTI DEVI")).toBe("SHANTI DEVI");
    expect(normalizeMerchantName("Mr. Anil Mehta")).toBe("ANIL MEHTA");
    expect(normalizeMerchantName("SMT GEETA")).toBe("GEETA");
    expect(normalizeMerchantName("SHRI RAJESH SHARMA")).toBe("RAJESH SHARMA");
  });

  it("leaves brands and shops on the first-word key", () => {
    expect(normalizeMerchantName("ZOMATO CYBS")).toBe("ZOMATO");
    expect(normalizeMerchantName("SWIGGY INSTAMART")).toBe("SWIGGY");
    expect(normalizeMerchantName("MITHILESH EGG ROLL SHOP")).toBe("MITHILESH");
    expect(normalizeMerchantName("SHARMA SWEETS")).toBe("SHARMA");
    expect(normalizeMerchantName("BURGER KING")).toBe("BURGER KING");
  });

  it("keeps the generic-lead rule for shop names", () => {
    expect(normalizeMerchantName("SRI KRISHNA STORES")).toBe("SRI KRISHNA");
  });

  it("does not treat a lone surname-like word or a long name as a person", () => {
    expect(normalizeMerchantName("KUMAR")).toBe("KUMAR");
    expect(normalizeMerchantName("RAJ MEDICAL HALL AND GENERAL SINGH")).toBe("RAJ");
  });
});

describe("parsedFromMessage", () => {
  const stored = (parsed: object): RawMessage =>
    ({ parsedJson: JSON.stringify(parsed) }) as RawMessage;

  it("re-derives the routing key from the merchant (old staged messages)", () => {
    const p = parsedFromMessage(stored({ merchant: "MRS SHANTI DEVI", merchantNorm: "MRS" }));
    expect(p?.merchantNorm).toBe("SHANTI DEVI");
  });

  it("keeps the stored key when there is no merchant", () => {
    const p = parsedFromMessage(stored({ merchant: null, merchantNorm: "X" }));
    expect(p?.merchantNorm).toBe("X");
  });
});

describe("nameKey", () => {
  it("uppercases, keeps letters only and drops leading titles", () => {
    expect(nameKey("  Mr. Asha  Verma ")).toBe("ASHA VERMA");
    expect(nameKey("SMT. ASHA-VERMA")).toBe("ASHA VERMA");
    expect(nameKey(null)).toBe("");
  });
});

describe("isSelfTransfer", () => {
  const own = "Asha Verma";
  const named = (merchant: string | null) => ({ merchant });

  it("matches the whole name regardless of case, spacing and titles", () => {
    expect(isSelfTransfer(named("ASHA VERMA"), own)).toBe(true);
    expect(isSelfTransfer(named("asha  verma"), own)).toBe(true);
    expect(isSelfTransfer(named("MR ASHA VERMA"), own)).toBe(true);
  });

  it("never matches family members, partial or cut-short names", () => {
    expect(isSelfTransfer(named("AKASH VERMA"), own)).toBe(false);
    expect(isSelfTransfer(named("ASHA VE"), own)).toBe(false); // ICICI-style truncation
    expect(isSelfTransfer(named("ASHA VERMA STORES"), own)).toBe(false);
    expect(isSelfTransfer(named("VERMA"), own)).toBe(false);
  });

  it("is off when no name is set or the message has no payee", () => {
    expect(isSelfTransfer(named("ASHA VERMA"), null)).toBe(false);
    expect(isSelfTransfer(named("ASHA VERMA"), "   ")).toBe(false);
    expect(isSelfTransfer(named(null), own)).toBe(false);
    expect(isSelfTransfer(null, own)).toBe(false);
  });
});

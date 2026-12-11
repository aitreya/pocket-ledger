import { isAutoCommittable } from "@/ingestion/autoCommitRules";
import type { ParsedMessage } from "@/types";

const complete: ParsedMessage = {
  amount: 100,
  type: "DEBIT",
  merchant: "Swiggy",
  merchantNorm: "SWIGGY",
  upiId: null,
  upiClass: null,
  accountLast4: "1234",
  ref: null,
  occurredAt: null,
};

describe("isAutoCommittable", () => {
  it("accepts a message with name + amount + type", () => {
    expect(isAutoCommittable(complete)).toBe(true);
  });

  it("rejects null", () => {
    expect(isAutoCommittable(null)).toBe(false);
  });

  it("requires a positive amount", () => {
    expect(isAutoCommittable({ ...complete, amount: null })).toBe(false);
    expect(isAutoCommittable({ ...complete, amount: 0 })).toBe(false);
  });

  it("requires a debit/credit type", () => {
    expect(isAutoCommittable({ ...complete, type: null })).toBe(false);
  });

  it("treats a VPA as a valid name when merchant text is absent", () => {
    expect(
      isAutoCommittable({
        ...complete,
        merchant: null,
        merchantNorm: null,
        upiId: "alice@okbank",
      })
    ).toBe(true);
  });

  it("rejects when no name is present (all blank/whitespace)", () => {
    expect(
      isAutoCommittable({
        ...complete,
        merchant: "  ",
        merchantNorm: " ",
        upiId: null,
      })
    ).toBe(false);
  });
});

import {
  applyPayment,
  isBalanced,
  lineOutstanding,
  splitAllOnOthers,
  splitEqually,
  sumShares,
  unassigned,
} from "@/lib/split";

describe("splitEqually", () => {
  it("divides evenly when it divides evenly", () => {
    expect(splitEqually(1000, 4)).toEqual([250, 250, 250, 250]);
  });

  it("gives the indivisible remainder to the first (my) share", () => {
    // 1000 / 3 = 333.33 each, 1 paisa left over → mine.
    expect(splitEqually(1000, 3)).toEqual([333.34, 333.33, 333.33]);
  });

  it("always sums back to the exact total", () => {
    for (const total of [1000, 999.99, 0.03, 1, 7.77, 123456.78]) {
      for (const n of [1, 2, 3, 4, 5, 6, 7, 11]) {
        expect(isBalanced(total, splitEqually(total, n))).toBe(true);
      }
    }
  });

  it("handles a single participant", () => {
    expect(splitEqually(420.5, 1)).toEqual([420.5]);
  });

  it("returns nothing for a non-positive count", () => {
    expect(splitEqually(100, 0)).toEqual([]);
  });

  it("splits amounts smaller than the participant count", () => {
    // 2 paise across 3 people — two get a paisa, and mine takes the odd one.
    const shares = splitEqually(0.02, 3);
    expect(sumShares(shares)).toBe(0.02);
    expect(shares[0]).toBe(0.02);
  });
});

describe("splitAllOnOthers", () => {
  it("zeroes my share and splits the rest", () => {
    expect(splitAllOnOthers(900, 3)).toEqual([0, 300, 300, 300]);
  });

  it("keeps the total exact, remainder going to the first other person", () => {
    const shares = splitAllOnOthers(100, 3);
    expect(shares[0]).toBe(0);
    expect(sumShares(shares)).toBe(100);
    expect(shares[1]).toBe(33.34);
  });

  it("falls back to my share when there is nobody else", () => {
    expect(splitAllOnOthers(500, 0)).toEqual([500]);
  });
});

describe("unassigned", () => {
  it("is zero for a balanced split", () => {
    expect(unassigned(1000, [333.34, 333.33, 333.33])).toBe(0);
  });

  it("is positive when shares fall short", () => {
    expect(unassigned(1000, [250, 250])).toBe(500);
  });

  it("is negative when shares overshoot", () => {
    expect(unassigned(1000, [600, 600])).toBe(-200);
  });

  it("does not drift on values that break float math", () => {
    // 0.1 + 0.2 !== 0.3 in floating point; in paise it does.
    expect(unassigned(0.3, [0.1, 0.2])).toBe(0);
  });
});

describe("applyPayment", () => {
  const lines = [
    { id: "a", amount: 250, settledAmount: 0 },
    { id: "b", amount: 100, settledAmount: 0 },
  ];

  it("fully settles the oldest line first", () => {
    const { updates, leftover } = applyPayment(lines, 250);
    expect(updates).toEqual([{ id: "a", settledAmount: 250 }]);
    expect(leftover).toBe(0);
  });

  it("partially settles a line", () => {
    const { updates, leftover } = applyPayment(lines, 200);
    expect(updates).toEqual([{ id: "a", settledAmount: 200 }]);
    expect(leftover).toBe(0);
  });

  it("spills over into later lines", () => {
    const { updates, leftover } = applyPayment(lines, 300);
    expect(updates).toEqual([
      { id: "a", settledAmount: 250 },
      { id: "b", settledAmount: 50 },
    ]);
    expect(leftover).toBe(0);
  });

  it("reports the excess when the payment exceeds what is owed", () => {
    const { updates, leftover } = applyPayment(lines, 400);
    expect(updates).toEqual([
      { id: "a", settledAmount: 250 },
      { id: "b", settledAmount: 100 },
    ]);
    expect(leftover).toBe(50);
  });

  it("skips lines that are already settled", () => {
    const { updates } = applyPayment(
      [
        { id: "a", amount: 250, settledAmount: 250 },
        { id: "b", amount: 100, settledAmount: 0 },
      ],
      100
    );
    expect(updates).toEqual([{ id: "b", settledAmount: 100 }]);
  });

  it("continues from an existing partial settlement", () => {
    const { updates } = applyPayment(
      [{ id: "a", amount: 250, settledAmount: 200 }],
      50
    );
    expect(updates).toEqual([{ id: "a", settledAmount: 250 }]);
  });

  it("does nothing for a zero payment", () => {
    expect(applyPayment(lines, 0)).toEqual({ updates: [], leftover: 0 });
  });
});

describe("lineOutstanding", () => {
  it("subtracts what has been settled", () => {
    expect(lineOutstanding({ amount: 250, settledAmount: 100 })).toBe(150);
  });

  it("never goes negative on an overpaid line", () => {
    expect(lineOutstanding({ amount: 250, settledAmount: 300 })).toBe(0);
  });
});

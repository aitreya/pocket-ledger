import { bucketByDay, cumulative, daysBetween, elapsedDays, paceDelta } from "../pace";

const oct1 = new Date(2026, 9, 1).getTime();
const nov1 = new Date(2026, 10, 1).getTime();

describe("pace", () => {
  it("counts local days in a month", () => {
    expect(daysBetween(oct1, nov1)).toBe(31);
    expect(daysBetween(new Date(2026, 1, 1).getTime(), new Date(2026, 2, 1).getTime())).toBe(28);
  });

  it("buckets amounts by local day and ignores out-of-range rows", () => {
    const rows = [
      { ts: new Date(2026, 9, 1, 9).getTime(), amount: 100 },
      { ts: new Date(2026, 9, 1, 23, 59).getTime(), amount: 50 },
      { ts: new Date(2026, 9, 31, 22).getTime(), amount: 10 },
      { ts: new Date(2026, 10, 1, 0, 0).getTime(), amount: 999 },
      { ts: new Date(2026, 8, 30, 23).getTime(), amount: 999 },
    ];
    const daily = bucketByDay(rows, oct1, nov1);
    expect(daily).toHaveLength(31);
    expect(daily[0]).toBe(150);
    expect(daily[30]).toBe(10);
    expect(daily.reduce((a, b) => a + b, 0)).toBe(160);
  });

  it("builds a running total", () => {
    expect(cumulative([1, 0, 2, 3])).toEqual([1, 1, 3, 6]);
    expect(cumulative([])).toEqual([]);
  });

  it("knows how far into the month we are", () => {
    expect(elapsedDays(oct1, 31, new Date(2026, 9, 12, 15).getTime())).toBe(12);
    expect(elapsedDays(oct1, 31, new Date(2026, 11, 1).getTime())).toBe(31);
    expect(elapsedDays(oct1, 31, new Date(2026, 8, 1).getTime())).toBe(0);
  });

  it("compares against last month at the same day", () => {
    expect(paceDelta([10, 20, 30], [10, 25, 40], 2)).toBeCloseTo(-0.2);
    expect(paceDelta([10, 20, 30], [0, 0, 0], 3)).toBeNull();
    expect(paceDelta([10, 20, 30], [5, 10], 3)).toBe(2); // last month shorter: use its last day
    expect(paceDelta([], [1], 1)).toBeNull();
  });
});

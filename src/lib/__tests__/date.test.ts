/// <reference types="jest" />
import { resolveOccurredAt } from "../date";

// Dates are built with local-time constructors so these assertions are
// timezone-independent (resolveOccurredAt reads local h/m/s).
describe("resolveOccurredAt", () => {
  it("falls back to the SMS receipt when no date was parsed", () => {
    const received = new Date(2026, 5, 28, 14, 23, 7).getTime();
    expect(resolveOccurredAt(null, received)).toBe(received);
    expect(resolveOccurredAt(undefined, received)).toBe(received);
  });

  it("keeps a parsed timestamp that already has a clock time", () => {
    const occurred = new Date(2026, 5, 28, 21, 0, 24).getTime();
    const received = new Date(2026, 5, 28, 21, 1, 0).getTime();
    expect(resolveOccurredAt(occurred, received)).toBe(occurred);
  });

  it("borrows the time of day from the receipt for a date-only value", () => {
    const occurred = new Date(2026, 5, 28, 0, 0, 0).getTime(); // local midnight
    const received = new Date(2026, 5, 28, 9, 11, 31).getTime();
    const out = new Date(resolveOccurredAt(occurred, received));
    expect(out.getFullYear()).toBe(2026);
    expect(out.getMonth()).toBe(5);
    expect(out.getDate()).toBe(28);
    expect(out.getHours()).toBe(9);
    expect(out.getMinutes()).toBe(11);
    expect(out.getSeconds()).toBe(31);
  });

  it("keeps the parsed date but borrows time when receipt lands on another day", () => {
    const occurred = new Date(2026, 5, 28, 0, 0, 0).getTime(); // txn dated the 28th
    const received = new Date(2026, 5, 29, 0, 5, 0).getTime(); // SMS arrived past midnight
    const out = new Date(resolveOccurredAt(occurred, received));
    expect(out.getDate()).toBe(28); // date stays authoritative
    expect(out.getHours()).toBe(0);
    expect(out.getMinutes()).toBe(5);
  });
});

/**
 * Split arithmetic.
 *
 * All of it runs on integer paise, never rupee floats. ₹1000 / 3 in floating
 * point gives three shares that sum to 999.9999999999999, which would leave a
 * phantom remainder in the editor and break the
 * `my_share + Σ splits = amount` invariant the DAO relies on. Converting to
 * paise up front makes every split exact by construction.
 */

/** Rupees → integer paise (nearest paisa). */
export function toPaise(rupees: number): number {
  return Math.round(rupees * 100);
}

/** Integer paise → rupees. */
export function toRupees(paise: number): number {
  return paise / 100;
}

/**
 * Divides `total` into `n` equal shares, handing the indivisible remainder to
 * the *first* share. Callers put me first, so I absorb the stray paise rather
 * than a friend ending up owing ₹333.34 against everyone else's ₹333.33.
 */
export function splitEqually(total: number, n: number): number[] {
  if (n <= 0) return [];
  const totalPaise = toPaise(total);
  const base = Math.floor(totalPaise / n);
  const remainder = totalPaise - base * n;
  return Array.from({ length: n }, (_, i) =>
    toRupees(base + (i === 0 ? remainder : 0))
  );
}

/**
 * Divides `total` across `n` people while I keep nothing — the "I paid for
 * someone else" case. Returns [myShare = 0, ...theirShares]; the remainder goes
 * to the first *other* person since I'm not taking a share at all.
 */
export function splitAllOnOthers(total: number, others: number): number[] {
  if (others <= 0) return [total];
  return [0, ...splitEqually(total, others)];
}

/** Sum of a share list, exact to the paisa. */
export function sumShares(shares: number[]): number {
  return toRupees(shares.reduce((acc, s) => acc + toPaise(s), 0));
}

/**
 * What's still unassigned: positive when shares fall short of the total,
 * negative when they overshoot, exactly 0 when the split balances.
 */
export function unassigned(total: number, shares: number[]): number {
  return toRupees(toPaise(total) - toPaise(sumShares(shares)));
}

/** True when the shares account for the total to the paisa. */
export function isBalanced(total: number, shares: number[]): boolean {
  return toPaise(total) === toPaise(sumShares(shares));
}

/**
 * Applies a payment across open split lines, oldest first — how "settle up"
 * turns one amount into per-line updates. Returns the new `settledAmount` for
 * each line the payment touches, plus whatever couldn't be applied because the
 * payment exceeded what was owed.
 */
export function applyPayment(
  lines: { id: string; amount: number; settledAmount: number }[],
  payment: number
): { updates: { id: string; settledAmount: number }[]; leftover: number } {
  let remaining = toPaise(payment);
  const updates: { id: string; settledAmount: number }[] = [];
  for (const line of lines) {
    if (remaining <= 0) break;
    const owed = toPaise(line.amount) - toPaise(line.settledAmount);
    if (owed <= 0) continue;
    const applied = Math.min(owed, remaining);
    remaining -= applied;
    updates.push({
      id: line.id,
      settledAmount: toRupees(toPaise(line.settledAmount) + applied),
    });
  }
  return { updates, leftover: toRupees(remaining) };
}

/** Outstanding on a single line. */
export function lineOutstanding(line: {
  amount: number;
  settledAmount: number;
}): number {
  return toRupees(
    Math.max(0, toPaise(line.amount) - toPaise(line.settledAmount))
  );
}

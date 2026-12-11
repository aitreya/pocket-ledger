/**
 * Month pacing maths for the Home pace chart: daily buckets, running totals
 * and "vs last month at the same point" comparisons. Pure, so it is tested.
 */

/** Local midnight of the day containing `ts`. */
function dayStart(ts: number): number {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/** Number of local calendar days in [startTs, endTs). */
export function daysBetween(startTs: number, endTs: number): number {
  let n = 0;
  const d = new Date(dayStart(startTs));
  while (d.getTime() < endTs) {
    n++;
    d.setDate(d.getDate() + 1);
  }
  return n;
}

/** Sums `amount` per local day; index 0 is the day containing `startTs`. */
export function bucketByDay(
  rows: { ts: number; amount: number }[],
  startTs: number,
  endTs: number
): number[] {
  const days = daysBetween(startTs, endTs);
  const out = new Array<number>(days).fill(0);
  const first = new Date(dayStart(startTs));
  for (const r of rows) {
    if (r.ts < startTs || r.ts >= endTs) continue;
    const d = new Date(r.ts);
    // Calendar-day difference, safe across DST changes.
    const idx = Math.round(
      (Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) -
        Date.UTC(first.getFullYear(), first.getMonth(), first.getDate())) /
        86_400_000
    );
    if (idx >= 0 && idx < days) out[idx] += r.amount ?? 0;
  }
  return out;
}

/** Running total: out[i] = sum of daily[0..i]. */
export function cumulative(daily: number[]): number[] {
  let sum = 0;
  return daily.map((v) => (sum += v));
}

/**
 * How many days of the month to compare: up to today for the current month,
 * the whole month for past months, 0 for future months.
 */
export function elapsedDays(monthStart: number, daysInMonth: number, now = Date.now()): number {
  const start = dayStart(monthStart);
  if (now < start) return 0;
  const today = dayStart(now);
  const idx = Math.round((today - start) / 86_400_000) + 1;
  return Math.min(daysInMonth, Math.max(0, idx));
}

/**
 * Change vs last month at the same day of the month, as a fraction
 * (0.08 = 8% more). `null` when there is nothing to compare against.
 */
export function paceDelta(thisCum: number[], lastCum: number[], day: number): number | null {
  if (day <= 0 || thisCum.length === 0 || lastCum.length === 0) return null;
  const now = thisCum[Math.min(day, thisCum.length) - 1] ?? 0;
  const then = lastCum[Math.min(day, lastCum.length) - 1] ?? 0;
  if (then <= 0) return null;
  return (now - then) / then;
}

import {
  addMonths,
  format,
  isSameMonth,
  isToday,
  isYesterday,
  startOfMonth,
} from "date-fns";

/** Month boundaries in the device's local timezone, as epoch ms [start, end). */
export function monthBounds(date: Date): { start: number; end: number } {
  const start = startOfMonth(date).getTime();
  const end = startOfMonth(addMonths(date, 1)).getTime();
  return { start, end };
}

export function shiftMonth(date: Date, delta: number): Date {
  return startOfMonth(addMonths(date, delta));
}

/** "June 2026" */
export function monthLabel(date: Date): string {
  return format(date, "MMMM yyyy");
}

/** Stable key for a month, e.g. "2026-06". */
export function monthKey(date: Date): string {
  return format(date, "yyyy-MM");
}

export function isCurrentMonth(date: Date): boolean {
  return isSameMonth(date, new Date());
}

/** Day-group key for the ledger, e.g. "2026-06-25". */
export function dayKey(ts: number): string {
  return format(new Date(ts), "yyyy-MM-dd");
}

/** Sticky ledger header: "Today" / "Yesterday" / "Thu, 25 Jun" (year only when not the current one). */
export function dayHeaderLabel(ts: number): string {
  const d = new Date(ts);
  if (isToday(d)) return "Today";
  if (isYesterday(d)) return "Yesterday";
  return d.getFullYear() === new Date().getFullYear()
    ? format(d, "EEE, d MMM")
    : format(d, "EEE, d MMM yyyy");
}

/** "2:14 PM" */
export function formatTime(ts: number): string {
  return format(new Date(ts), "h:mm a");
}

/** Modal "When" field: "Today, 2:14 PM" / "25 Jun 2026, 2:14 PM". */
export function formatWhen(ts: number): string {
  const d = new Date(ts);
  if (isToday(d)) return `Today, ${format(d, "h:mm a")}`;
  if (isYesterday(d)) return `Yesterday, ${format(d, "h:mm a")}`;
  return format(d, "d MMM yyyy, h:mm a");
}

/**
 * Best timestamp for an auto (SMS) transaction. Prefers the time parsed from the
 * message; if absent, uses when the SMS arrived. When the parsed value is
 * date-only (local midnight — banks often omit the clock on UPI/credit alerts),
 * keep the parsed *date* but borrow the *time of day* from the SMS receipt,
 * which lands within seconds of the real transaction.
 */
export function resolveOccurredAt(
  occurredAt: number | null | undefined,
  receivedAt: number
): number {
  if (occurredAt == null) return receivedAt;
  const d = new Date(occurredAt);
  const dateOnly =
    d.getHours() === 0 &&
    d.getMinutes() === 0 &&
    d.getSeconds() === 0 &&
    d.getMilliseconds() === 0;
  if (!dateOnly) return occurredAt;
  const r = new Date(receivedAt);
  d.setHours(r.getHours(), r.getMinutes(), r.getSeconds(), r.getMilliseconds());
  return d.getTime();
}

// CSV-friendly, sortable formats.
export function csvDate(ts: number): string {
  return format(new Date(ts), "yyyy-MM-dd");
}
export function csvTime(ts: number): string {
  return format(new Date(ts), "HH:mm");
}

/** Compact date for list meta: "Today", "Yesterday", "5 Dec", or "5 Dec 2025" for other years. */
export function formatShortDate(ts: number): string {
  const d = new Date(ts);
  if (isToday(d)) return "Today";
  if (isYesterday(d)) return "Yesterday";
  return format(d, d.getFullYear() === new Date().getFullYear() ? "d MMM" : "d MMM yyyy");
}

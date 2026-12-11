import type { TransactionWithTags } from "@/types";
import { accountDisplayName } from "./account";
import { csvDate, csvTime } from "./date";

const BOM = "﻿";
const EOL = "\r\n";

const HEADER = [
  "date",
  "time",
  "type",
  "amount",
  "signed_amount",
  "my_share",
  "category",
  "tags",
  "note",
  "profile",
  "account",
  "excluded",
  "reimbursement",
  "transaction_id",
] as const;

/**
 * Quotes a field per RFC 4180 (wrap in quotes if it contains comma/quote/newline;
 * double embedded quotes). `guard` adds CSV-injection protection for free-text
 * fields by prefixing a leading `'` to anything starting with = + - @.
 *
 * Numeric/app-controlled fields (amount, signed_amount, dates) pass guard=false
 * so signed_amount stays a real number a spreadsheet can SUM.
 */
function field(value: string | null | undefined, guard: boolean): string {
  let s = value ?? "";
  if (guard && /^[=+\-@]/.test(s)) s = `'${s}`;
  if (/[",\n\r]/.test(s)) s = `"${s.replace(/"/g, '""')}"`;
  return s;
}

/**
 * Builds the deterministic CSV for a set of transactions. Fixed column order,
 * UTF-8 BOM prefix (so Sheets/Excel render ₹ correctly), tags joined with "; ".
 * An empty `rows` array yields a header-only file (a clear signal, not an error).
 *
 * `amount` is what left the account; `my_share` is what was actually mine after
 * splitting (equal to `amount` when unsplit) — sum that column, not
 * `signed_amount`, to reconcile against the in-app totals. Who a transaction was
 * split with isn't exported: that's a per-person shape, not a per-row one.
 */
export function buildCSV(
  rows: TransactionWithTags[],
  profileName: string
): string {
  const lines: string[] = [HEADER.join(",")];

  for (const r of rows) {
    const signed = r.type === "DEBIT" ? -r.amount : r.amount;
    const tags = r.tags.map((t) => t.name).join("; ");
    lines.push(
      [
        field(csvDate(r.timestamp), false),
        field(csvTime(r.timestamp), false),
        field(r.type, false),
        field(r.amount.toFixed(2), false),
        field(signed.toFixed(2), false),
        field((r.myShare ?? r.amount).toFixed(2), false),
        field(r.categoryName ?? "Uncategorized", true),
        field(tags, true),
        field(r.note, true),
        field(profileName, true),
        field(r.account ? accountDisplayName(r.account) : "", true),
        field(r.excluded ? "yes" : "no", false),
        field(r.reimbursement ? "yes" : "no", false),
        field(r.id, false),
      ].join(",")
    );
  }

  return BOM + lines.join(EOL) + EOL;
}

/** ledger-<profile-slug>-<YYYY-MM>.csv */
export function csvFileName(profileName: string, monthKey: string): string {
  const slug =
    profileName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "profile";
  return `ledger-${slug}-${monthKey}.csv`;
}

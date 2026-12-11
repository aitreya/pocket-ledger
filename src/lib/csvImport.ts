import { isValid, parse } from "date-fns";
import type { TxType } from "@/types";

/**
 * Pure CSV → transaction-row parsing for the importer. No DB, no native code, so
 * it is fully unit-testable. Auto-detects three shapes from the header row:
 *
 *  - "app"      — this app's own export (has `signed_amount`/`transaction_id`),
 *                 so its rows round-trip (not a full backup — see src/backup).
 *  - "standard" — the common external layout: TIME, TYPE, AMOUNT, CATEGORY,
 *                 ACCOUNT, NOTES (dates like "Apr 05, 2026 6:40 PM",
 *                 types like "(+) Income" / "(-) Expense").
 *  - "generic"  — anything else with recognizable date/amount/type columns,
 *                 matched by header name in any order.
 *
 * Columns are located by header name, so order doesn't matter and unknown extra
 * columns are ignored. The ACCOUNT column is intentionally dropped (accounts in
 * this app are SMS-derived bank+last4, not free-text names).
 */

export type ImportFormat = "app" | "standard" | "generic";

export interface ImportRow {
  timestamp: number;
  type: TxType;
  /** Always a positive magnitude (schema CHECK amount > 0). */
  amount: number;
  categoryName: string | null;
  note: string | null;
  tagNames: string[];
  excluded: boolean;
  /** transaction_id from an app-format file, used for exact dedup on re-import. */
  sourceId: string | null;
}

export interface ImportRowError {
  /** 1-based line number in the source file (header is line 1). */
  line: number;
  reason: string;
}

export interface ParseResult {
  format: ImportFormat;
  formatLabel: string;
  rows: ImportRow[];
  errors: ImportRowError[];
  /** Count of data rows seen (rows.length + errors.length). */
  totalDataRows: number;
}

/** Thrown when the file isn't usable at all (empty, or no date/amount/type columns). */
export class CsvParseError extends Error {}

// Reference at local midnight so date-only values parse to 00:00 local (the time
// fields absent from the format are copied from this reference).
const REF = new Date(2000, 0, 1, 0, 0, 0, 0);

const DATETIME_FORMATS = [
  "MMM dd, yyyy h:mm a",
  "MMM d, yyyy h:mm a",
  "MMMM dd, yyyy h:mm a",
  "MMMM d, yyyy h:mm a",
  "yyyy-MM-dd HH:mm",
  "yyyy-MM-dd HH:mm:ss",
  "yyyy-MM-dd'T'HH:mm:ss",
  "yyyy-MM-dd'T'HH:mm",
  "dd/MM/yyyy HH:mm",
  "MM/dd/yyyy HH:mm",
  "dd-MM-yyyy HH:mm",
];

const DATE_FORMATS = [
  "yyyy-MM-dd",
  "MMM dd, yyyy",
  "MMM d, yyyy",
  "MMMM dd, yyyy",
  "MMMM d, yyyy",
  "dd MMM yyyy",
  "dd/MM/yyyy",
  "MM/dd/yyyy",
  "dd-MM-yyyy",
];

/**
 * RFC-4180-ish tokenizer. Handles quoted fields with embedded commas, escaped
 * quotes (`""`), CRLF/LF line endings, and a leading UTF-8 BOM. Lenient about
 * whitespace and stray characters after a closing quote (real-world exporters,
 * incl. the sample, pad lines with a trailing space).
 */
export function tokenizeCsv(text: string): string[][] {
  const s = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  let afterQuote = false; // closed a quoted field; ignore padding until delimiter
  let i = 0;

  const endField = () => {
    row.push(field);
    field = "";
    afterQuote = false;
  };
  const endRow = () => {
    endField();
    rows.push(row);
    row = [];
  };

  while (i < s.length) {
    const c = s[i];
    if (inQuotes) {
      if (c === '"') {
        if (s[i + 1] === '"') {
          field += '"';
          i += 2;
          continue;
        }
        inQuotes = false;
        afterQuote = true;
        i += 1;
        continue;
      }
      field += c;
      i += 1;
      continue;
    }
    if (c === '"' && field.trim() === "" && !afterQuote) {
      inQuotes = true;
      field = ""; // drop any leading whitespace before the opening quote
      i += 1;
      continue;
    }
    if (c === ",") {
      endField();
      i += 1;
      continue;
    }
    if (c === "\r") {
      i += 1;
      continue;
    }
    if (c === "\n") {
      endRow();
      i += 1;
      continue;
    }
    if (afterQuote && (c === " " || c === "\t")) {
      i += 1; // padding after a closing quote
      continue;
    }
    field += c;
    i += 1;
  }
  if (field.length > 0 || row.length > 0) endRow();

  // Drop fully blank rows (trailing newline, padding lines).
  return rows.filter((r) => r.some((f) => f.trim() !== ""));
}

function findCol(headers: string[], ...names: string[]): number {
  for (const name of names) {
    const i = headers.indexOf(name);
    if (i !== -1) return i;
  }
  return -1;
}

const at = (row: string[], col: number): string =>
  col >= 0 ? (row[col] ?? "").trim() : "";

function tryParseDate(value: string, formats: string[]): number | null {
  for (const f of formats) {
    const d = parse(value, f, REF);
    if (isValid(d)) return d.getTime();
  }
  return null;
}

function resolveTimestamp(
  row: string[],
  dateCol: number,
  timeCol: number
): number | null {
  const dateVal = at(row, dateCol);
  const timeVal = at(row, timeCol);

  // App format: separate date + time-of-day columns.
  if (dateVal && timeVal && dateCol !== timeCol) {
    const combined = tryParseDate(`${dateVal} ${timeVal}`, [
      "yyyy-MM-dd HH:mm",
      "yyyy-MM-dd H:mm",
      "yyyy-MM-dd HH:mm:ss",
    ]);
    if (combined != null) return combined;
  }

  // A single column carrying a full datetime (the sample's TIME column).
  const single = timeVal || dateVal;
  if (single) {
    const dt = tryParseDate(single, DATETIME_FORMATS);
    if (dt != null) return dt;
    const dOnly = tryParseDate(single, DATE_FORMATS);
    if (dOnly != null) return dOnly;
  }
  if (dateVal && dateVal !== single) {
    const dOnly = tryParseDate(dateVal, DATE_FORMATS);
    if (dOnly != null) return dOnly;
  }
  return null;
}

function mapType(raw: string): TxType | null {
  const s = raw.toLowerCase();
  if (!s) return null;
  if (s.includes("(+)") || s.includes("credit") || s.includes("income")) {
    return "CREDIT";
  }
  if (s.includes("(-)") || s.includes("debit") || s.includes("expense")) {
    return "DEBIT";
  }
  if (s.startsWith("+")) return "CREDIT";
  if (s.startsWith("-")) return "DEBIT";
  return null;
}

/** Parses a magnitude from a money cell ("₹6,200.00", "-95.55", "(+) 100"). */
function parseMagnitude(raw: string): number | null {
  const cleaned = raw.replace(/[^0-9.]/g, "");
  if (!cleaned) return null;
  const n = Math.abs(parseFloat(cleaned));
  return Number.isFinite(n) && n > 0 ? n : null;
}

function signOf(raw: string): TxType | null {
  const cleaned = raw.replace(/[^0-9.\-]/g, "");
  const n = parseFloat(cleaned);
  if (!Number.isFinite(n) || n === 0) return null;
  return n < 0 ? "DEBIT" : "CREDIT";
}

function splitTags(raw: string): string[] {
  return raw
    .split(/[;,]/)
    .map((t) => t.trim())
    .filter(Boolean);
}

const isExcluded = (raw: string): boolean =>
  /^(yes|true|1|y)$/i.test(raw.trim());

function cleanCategory(raw: string): string | null {
  const v = raw.trim();
  if (!v || v.toLowerCase() === "uncategorized") return null;
  return v;
}

/**
 * Parses CSV text into importable rows + per-row errors. Throws `CsvParseError`
 * only when the file is structurally unusable (empty, or missing the date /
 * amount / type columns needed to build a transaction at all).
 */
export function parseImportCsv(text: string): ParseResult {
  const table = tokenizeCsv(text);
  if (table.length === 0) {
    throw new CsvParseError("The file is empty.");
  }
  const headers = table[0].map((h) => h.trim().toLowerCase());

  const dateCol = findCol(headers, "date");
  const timeCol = findCol(
    headers,
    "time",
    "datetime",
    "date_time",
    "date/time",
    "timestamp"
  );
  const typeCol = findCol(headers, "type", "transaction type");
  const amountCol = findCol(headers, "amount", "amt", "value");
  const signedCol = findCol(headers, "signed_amount", "signed amount");
  const categoryCol = findCol(headers, "category", "categories");
  const noteCol = findCol(
    headers,
    "note",
    "notes",
    "description",
    "remark",
    "remarks",
    "memo"
  );
  const tagsCol = findCol(headers, "tags", "tag", "labels");
  const excludedCol = findCol(headers, "excluded", "exclude");
  const idCol = findCol(headers, "transaction_id", "transaction id", "id");

  const hasDate = dateCol >= 0 || timeCol >= 0;
  const hasAmount = amountCol >= 0 || signedCol >= 0;
  // Type comes from an explicit type column, a signed_amount column, or — for
  // bare single-column exports — the sign of the amount itself.
  const hasType = typeCol >= 0 || signedCol >= 0 || amountCol >= 0;
  if (!hasDate || !hasAmount || !hasType) {
    throw new CsvParseError(
      "Couldn't find date, amount, and type columns. Expected a header row like: Time, Type, Amount, Category, Notes."
    );
  }

  const format: ImportFormat =
    signedCol >= 0 || idCol >= 0
      ? "app"
      : timeCol >= 0 && noteCol >= 0 && categoryCol >= 0 && amountCol >= 0
        ? "standard"
        : "generic";
  const formatLabel =
    format === "app"
      ? "App backup (round-trips)"
      : format === "standard"
        ? "Standard CSV"
        : "Generic CSV";

  const rows: ImportRow[] = [];
  const errors: ImportRowError[] = [];

  for (let r = 1; r < table.length; r++) {
    const line = r + 1; // header is line 1
    const row = table[r];

    const ts = resolveTimestamp(row, dateCol, timeCol);
    if (ts == null) {
      errors.push({ line, reason: `Unrecognized date "${at(row, timeCol >= 0 ? timeCol : dateCol)}".` });
      continue;
    }

    const typeSrc = typeCol >= 0 ? typeCol : signedCol >= 0 ? signedCol : amountCol;
    const type =
      typeCol >= 0 ? mapType(at(row, typeCol)) : signOf(at(row, typeSrc));
    if (!type) {
      errors.push({ line, reason: `Unrecognized type "${at(row, typeSrc)}".` });
      continue;
    }

    const amount =
      amountCol >= 0
        ? parseMagnitude(at(row, amountCol))
        : parseMagnitude(at(row, signedCol));
    if (amount == null) {
      errors.push({
        line,
        reason: `Invalid amount "${at(row, amountCol >= 0 ? amountCol : signedCol)}".`,
      });
      continue;
    }

    const note = at(row, noteCol) || null;
    rows.push({
      timestamp: ts,
      type,
      amount,
      categoryName: cleanCategory(at(row, categoryCol)),
      note,
      tagNames: tagsCol >= 0 ? splitTags(at(row, tagsCol)) : [],
      excluded: excludedCol >= 0 && isExcluded(at(row, excludedCol)),
      sourceId: at(row, idCol) || null,
    });
  }

  return { format, formatLabel, rows, errors, totalDataRows: table.length - 1 };
}

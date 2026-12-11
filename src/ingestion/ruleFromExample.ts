import { senderAddress } from "./email/address";
import { inferType } from "./ruleEngine";
import type { Channel, TxTypeMode } from "@/types";

/**
 * Turns a pasted sample SMS into a working declarative rule, so users never have
 * to write regex. The generated pattern anchors on the literal words around each
 * field (whitespace-flexible) and captures the field with a named group — then
 * the normal engine + live test confirm it. Power users can still fine-tune the
 * generated regex in Advanced mode.
 */

export interface FieldValues {
  amount?: string;
  last4?: string;
  date?: string;
  merchant?: string;
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// Common Indian bank-SMS date shapes, most specific first.
const DATE_PATTERNS: { src: string; fmt: string }[] = [
  { src: "\\d{4}-\\d{2}-\\d{2}:\\d{2}:\\d{2}:\\d{2}", fmt: "yyyy-MM-dd:HH:mm:ss" },
  { src: "\\d{2}-[A-Za-z]{3}-\\d{4}", fmt: "dd-MMM-yyyy" },
  { src: "\\d{2}-[A-Za-z]{3}-\\d{2}", fmt: "dd-MMM-yy" },
  { src: "\\d{4}-\\d{2}-\\d{2}", fmt: "yyyy-MM-dd" },
  { src: "\\d{2}/\\d{2}/\\d{4}", fmt: "dd/MM/yyyy" },
  { src: "\\d{2}/\\d{2}/\\d{2}", fmt: "dd/MM/yy" },
  { src: "\\d{1,2}-\\d{1,2}-\\d{4}", fmt: "d-M-yyyy" },
  { src: "\\d{2}-\\d{2}-\\d{2}", fmt: "dd-MM-yy" },
];

function inferDate(value: string): { src: string; fmt: string } | null {
  for (const p of DATE_PATTERNS) {
    if (new RegExp(`^${p.src}$`).test(value)) return p;
  }
  return null;
}

/** Best-effort initial field detection from a sample body (user can correct). */
export function detectFields(body: string): FieldValues {
  const out: FieldValues = {};

  const amount = body.match(/(?:Rs\.?|INR|₹)\s*([\d,]+(?:\.\d+)?)/i);
  if (amount) out.amount = amount[1];

  const last4 = body.match(
    /(?:a\/c|ac|acct|account|card|ending|xx|x)\s*[*xX]*(\d{3,6})\b/i
  );
  if (last4) out.last4 = last4[1];

  for (const p of DATE_PATTERNS) {
    const m = body.match(new RegExp(p.src));
    if (m) {
      out.date = m[0];
      break;
    }
  }

  const merchant = body.match(
    /(?:\bto\b|\bat\b|\btowards\b)\s+(.+?)(?:\s+on\s|\s*\(|\.\s|\.$|$|\n)/i
  );
  if (merchant) out.merchant = merchant[1].trim();

  return out;
}

/** Suggests an allowlist-style sender glob from a sample sender header. */
export function suggestSenderPattern(sender: string): string | null {
  // An email sender is matched by its exact address, never a loose token.
  if (looksLikeEmail(sender)) return senderAddress(sender);
  const tokens = sender.toUpperCase().match(/[A-Z]{4,}/g);
  if (!tokens || !tokens.length) return null;
  const longest = tokens.reduce((a, b) => (b.length >= a.length ? b : a));
  return `*${longest}`;
}

/** True for an email From value ("alerts@hdfcbank.bank.in", "slice <…@…>"). */
export function looksLikeEmail(sender: string): boolean {
  return /[^\s@<>]+@[^\s@<>]+\.[a-z]{2,}/i.test(sender);
}

interface Located {
  kind: "amount" | "last4" | "date" | "merchant";
  start: number;
  end: number;
  inner: string;
}

function words(text: string): string[] {
  return text.trim().split(/\s+/).filter(Boolean);
}

function leadConnector(text: string): string {
  const toks = words(text).slice(-6).map(escapeRegex);
  return toks.length ? `${toks.join("\\s+")}\\s*` : "";
}

function gapConnector(text: string): string {
  const toks = words(text).map(escapeRegex);
  return toks.length ? `\\s*${toks.join("\\s+")}\\s*` : "\\s*";
}

function trailingConnector(text: string): string {
  const toks = words(text).slice(0, 3).map(escapeRegex);
  return toks.length ? `\\s*${toks.join("\\s+")}` : "$";
}

/**
 * Builds a body regex (and matching date formats) by locating each provided
 * field value in the sample and stitching the literal text around them.
 */
export function generateRuleBody(
  body: string,
  values: FieldValues
): { bodyPattern: string; dateFormats: string[] } {
  const located: Located[] = [];
  let dateFormats: string[] = [];

  if (values.amount?.trim()) {
    const v = values.amount.trim();
    const i = body.indexOf(v);
    if (i >= 0) located.push({ kind: "amount", start: i, end: i + v.length, inner: "[\\d,]+(?:\\.\\d+)?" });
  }
  if (values.last4?.trim()) {
    const digits = values.last4.replace(/\D/g, "");
    if (digits) {
      const i = body.indexOf(digits);
      if (i >= 0) located.push({ kind: "last4", start: i, end: i + digits.length, inner: "\\d{3,6}" });
    }
  }
  if (values.date?.trim()) {
    const v = values.date.trim();
    const i = body.indexOf(v);
    if (i >= 0) {
      const inf = inferDate(v);
      located.push({ kind: "date", start: i, end: i + v.length, inner: inf ? inf.src : escapeRegex(v) });
      if (inf) dateFormats = [inf.fmt];
    }
  }
  if (values.merchant?.trim()) {
    const v = values.merchant.trim();
    const i = body.indexOf(v);
    if (i >= 0) located.push({ kind: "merchant", start: i, end: i + v.length, inner: ".+?" });
  }

  located.sort((a, b) => a.start - b.start);
  if (!located.length) return { bodyPattern: "", dateFormats: [] };

  let out = "";
  let cursor = 0;
  located.forEach((f, idx) => {
    const between = body.slice(cursor, f.start);
    out += idx === 0 ? leadConnector(between) : gapConnector(between);
    out += `(?<${f.kind}>${f.inner})`;
    cursor = f.end;
  });

  // A trailing lazy merchant needs an anchor to stop at; harmless otherwise.
  if (located[located.length - 1].kind === "merchant") {
    out += trailingConnector(body.slice(cursor));
  }

  return { bodyPattern: out, dateFormats };
}

export interface ExampleDraft {
  senderPattern: string | null;
  /** EMAIL when the sample's sender is an email address, else SMS. */
  channel: Channel;
  typeMode: TxTypeMode;
  values: FieldValues;
  bodyPattern: string;
  dateFormats: string[];
}

/** One-shot: sample → a ready-to-edit rule draft. */
export function draftFromExample(sender: string, body: string): ExampleDraft {
  const values = detectFields(body);
  const { bodyPattern, dateFormats } = generateRuleBody(body, values);
  return {
    senderPattern: suggestSenderPattern(sender),
    channel: looksLikeEmail(sender) ? "EMAIL" : "SMS",
    typeMode: inferType(body) ?? "AUTO",
    values,
    bodyPattern,
    dateFormats,
  };
}

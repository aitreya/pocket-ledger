/**
 * Just enough RFC 5322 / 2045-2047 to read bank alert emails on-device:
 * headers (folded, RFC 2047 encoded words), multipart bodies, base64 and
 * quoted-printable, and UTF-8 / Latin-1 / Windows-1252 charsets.
 *
 * Input is the raw message as a "binary string" (one char per byte, which is
 * how the native IMAP transport delivers it). No TextDecoder is needed, so the
 * same code runs on Hermes and under Jest.
 */

export interface ParsedEmail {
  from: string;
  subject: string;
  /** Epoch ms from the Date header, or null if missing/unparseable. */
  date: number | null;
  html: string | null;
  text: string | null;
}

type Headers = Map<string, string>;

interface Part {
  headers: Headers;
  body: string;
}

const MAX_DEPTH = 6;

export function parseEmail(raw: string): ParsedEmail {
  const root = splitPart(raw.replace(/\r\n/g, "\n"));
  const found: { html: string | null; text: string | null } = { html: null, text: null };
  collectBodies(root, found, 0);
  return {
    from: decodeHeader(root.headers.get("from") ?? ""),
    subject: decodeHeader(root.headers.get("subject") ?? "").trim(),
    date: parseMailDate(root.headers.get("date") ?? ""),
    html: found.html,
    text: found.text,
  };
}

function splitPart(source: string): Part {
  let split = source.indexOf("\n\n");
  // A header block with no body at all (e.g. truncated right after headers).
  if (split < 0) split = source.length;
  const head = source.slice(0, split).replace(/\n[ \t]+/g, " ");
  const headers: Headers = new Map();
  for (const line of head.split("\n")) {
    const i = line.indexOf(":");
    if (i <= 0) continue;
    const key = line.slice(0, i).trim().toLowerCase();
    // First occurrence wins (later Received-style repeats don't matter here).
    if (!headers.has(key)) headers.set(key, line.slice(i + 1).trim());
  }
  return { headers, body: source.slice(split + 2) };
}

interface ContentType {
  type: string;
  params: Record<string, string>;
}

export function parseContentType(value: string | undefined): ContentType {
  if (!value) return { type: "text/plain", params: { charset: "us-ascii" } };
  const [typePart, ...rest] = splitParams(value);
  const params: Record<string, string> = {};
  for (const p of rest) {
    const eq = p.indexOf("=");
    if (eq <= 0) continue;
    const key = p.slice(0, eq).trim().toLowerCase();
    let v = p.slice(eq + 1).trim();
    if (v.startsWith('"') && v.endsWith('"') && v.length >= 2) {
      v = v.slice(1, -1).replace(/\\(.)/g, "$1");
    }
    params[key] = v;
  }
  return { type: typePart.trim().toLowerCase() || "text/plain", params };
}

/** Splits on `;` outside quotes. */
function splitParams(value: string): string[] {
  const out: string[] = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < value.length; i++) {
    const c = value[i];
    if (c === '"' && value[i - 1] !== "\\") quoted = !quoted;
    if (c === ";" && !quoted) {
      out.push(cur);
      cur = "";
    } else {
      cur += c;
    }
  }
  out.push(cur);
  return out;
}

function collectBodies(
  part: Part,
  found: { html: string | null; text: string | null },
  depth: number
): void {
  if (depth > MAX_DEPTH) return;
  const ct = parseContentType(part.headers.get("content-type"));
  if (ct.type.startsWith("multipart/")) {
    const boundary = ct.params.boundary;
    if (!boundary) return;
    for (const child of splitMultipart(part.body, boundary)) {
      collectBodies(splitPart(child), found, depth + 1);
    }
    return;
  }
  const disposition = (part.headers.get("content-disposition") ?? "").toLowerCase();
  if (disposition.startsWith("attachment")) return;
  if (ct.type !== "text/html" && ct.type !== "text/plain") return;
  const key = ct.type === "text/html" ? "html" : "text";
  if (found[key] != null) return; // first one wins
  const bytes = decodeTransfer(part.body, part.headers.get("content-transfer-encoding"));
  found[key] = decodeCharset(bytes, ct.params.charset);
}

/** Parts between `--boundary` lines; tolerates a missing closing delimiter. */
function splitMultipart(body: string, boundary: string): string[] {
  const delim = `--${boundary}`;
  const parts: string[] = [];
  let current: string[] | null = null;
  for (const line of body.split("\n")) {
    const trimmed = line.trimEnd();
    if (trimmed === `${delim}--`) {
      if (current) parts.push(current.join("\n"));
      return parts;
    }
    if (trimmed === delim) {
      if (current) parts.push(current.join("\n"));
      current = [];
      continue;
    }
    current?.push(line);
  }
  if (current) parts.push(current.join("\n"));
  return parts;
}

function decodeTransfer(body: string, encoding: string | undefined): string {
  const enc = (encoding ?? "").trim().toLowerCase();
  if (enc === "base64") return decodeBase64(body);
  if (enc === "quoted-printable") return decodeQuotedPrintable(body);
  return body;
}

const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
const B64_INDEX: Record<string, number> = {};
for (let i = 0; i < B64.length; i++) B64_INDEX[B64[i]] = i;
// URL-safe alphabet, accepted leniently.
B64_INDEX["-"] = 62;
B64_INDEX["_"] = 63;

/** Base64 → binary string. Ignores whitespace and junk, stops at padding. */
export function decodeBase64(input: string): string {
  const out: string[] = [];
  let buffer = 0;
  let bits = 0;
  for (let i = 0; i < input.length; i++) {
    const c = input[i];
    if (c === "=") break;
    const v = B64_INDEX[c];
    if (v === undefined) continue;
    buffer = (buffer << 6) | v;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out.push(String.fromCharCode((buffer >> bits) & 0xff));
    }
  }
  return out.join("");
}

/** Quoted-printable → binary string. */
export function decodeQuotedPrintable(input: string): string {
  return input
    .replace(/=[ \t]*\n/g, "") // soft line breaks
    .replace(/=([0-9A-Fa-f]{2})/g, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)));
}

// Windows-1252 0x80–0x9F (undefined slots map to themselves).
const CP1252: Record<number, number> = {
  0x80: 0x20ac, 0x82: 0x201a, 0x83: 0x0192, 0x84: 0x201e, 0x85: 0x2026, 0x86: 0x2020,
  0x87: 0x2021, 0x88: 0x02c6, 0x89: 0x2030, 0x8a: 0x0160, 0x8b: 0x2039, 0x8c: 0x0152,
  0x8e: 0x017d, 0x91: 0x2018, 0x92: 0x2019, 0x93: 0x201c, 0x94: 0x201d, 0x95: 0x2022,
  0x96: 0x2013, 0x97: 0x2014, 0x98: 0x02dc, 0x99: 0x2122, 0x9a: 0x0161, 0x9b: 0x203a,
  0x9c: 0x0153, 0x9e: 0x017e, 0x9f: 0x0178,
};

/** Binary string in `charset` → JS string. Unknown charsets are tried as UTF-8. */
export function decodeCharset(bytes: string, charset: string | undefined): string {
  const cs = (charset ?? "utf-8").trim().toLowerCase().split("*")[0];
  if (cs === "us-ascii" || cs === "ascii" || cs === "iso-8859-1" || cs === "latin1" || cs === "l1") {
    return bytes;
  }
  if (cs === "windows-1252" || cs === "cp1252") {
    let out = "";
    for (let i = 0; i < bytes.length; i++) {
      const b = bytes.charCodeAt(i);
      out += String.fromCharCode(CP1252[b] ?? b);
    }
    return out;
  }
  return decodeUtf8(bytes);
}

/** UTF-8 binary string → JS string; invalid sequences become U+FFFD. */
export function decodeUtf8(bytes: string): string {
  const units: number[] = [];
  const chunks: string[] = [];
  const flush = () => {
    chunks.push(String.fromCharCode(...units));
    units.length = 0;
  };
  const push = (cp: number) => {
    if (cp > 0xffff) {
      cp -= 0x10000;
      units.push(0xd800 + (cp >> 10), 0xdc00 + (cp & 0x3ff));
    } else {
      units.push(cp);
    }
    if (units.length > 4096) flush();
  };
  const n = bytes.length;
  let i = 0;
  while (i < n) {
    const b0 = bytes.charCodeAt(i) & 0xff;
    let need = 0;
    let cp = 0;
    let min = 0;
    if (b0 < 0x80) {
      push(b0);
      i++;
      continue;
    } else if (b0 >= 0xc2 && b0 <= 0xdf) {
      need = 1;
      cp = b0 & 0x1f;
      min = 0x80;
    } else if (b0 >= 0xe0 && b0 <= 0xef) {
      need = 2;
      cp = b0 & 0x0f;
      min = 0x800;
    } else if (b0 >= 0xf0 && b0 <= 0xf4) {
      need = 3;
      cp = b0 & 0x07;
      min = 0x10000;
    } else {
      push(0xfffd);
      i++;
      continue;
    }
    let ok = i + need < n;
    for (let k = 1; ok && k <= need; k++) {
      const b = bytes.charCodeAt(i + k) & 0xff;
      if ((b & 0xc0) !== 0x80) ok = false;
      else cp = (cp << 6) | (b & 0x3f);
    }
    if (!ok || cp < min || cp > 0x10ffff || (cp >= 0xd800 && cp <= 0xdfff)) {
      push(0xfffd);
      i++;
      continue;
    }
    push(cp);
    i += need + 1;
  }
  flush();
  return chunks.join("");
}

/**
 * Decodes RFC 2047 encoded words (`=?utf-8?B?...?=`, `=?UTF-8?Q?...?=`);
 * whitespace between two encoded words is dropped. Bare 8-bit header bytes
 * (SMTPUTF8 mail) are read as UTF-8.
 */
export function decodeHeader(value: string): string {
  const word = /=\?([^?\s]+)\?([BbQq])\?([^?\s]*)\?=/g;
  const decoded = value.replace(/(=\?[^?\s]+\?[BbQq]\?[^?\s]*\?=)\s+(?==\?)/g, "$1");
  let result = "";
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = word.exec(decoded))) {
    result += eightBit(decoded.slice(last, m.index));
    const [, charset, enc, payload] = m;
    const bytes =
      enc.toUpperCase() === "B"
        ? decodeBase64(payload)
        : payload
            .replace(/_/g, " ")
            .replace(/=([0-9A-Fa-f]{2})/g, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)));
    result += decodeCharset(bytes, charset);
    last = m.index + m[0].length;
  }
  result += eightBit(decoded.slice(last));
  return result.replace(/\s+/g, " ");
}

function eightBit(s: string): string {
  return /[\x80-\xff]/.test(s) ? decodeUtf8(s) : s;
}

const MONTHS: Record<string, number> = {
  jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11,
};

const ZONES: Record<string, number> = {
  UT: 0, UTC: 0, GMT: 0, Z: 0,
  EST: -300, EDT: -240, CST: -360, CDT: -300, MST: -420, MDT: -360, PST: -480, PDT: -420,
  // Ambiguous in general; this app's mail is Indian.
  IST: 330,
};

function toEpoch(
  day: number,
  mon: string,
  year: number,
  hh: number,
  mm: number,
  ss: number,
  zone: string | undefined
): number | null {
  const month = MONTHS[mon.slice(0, 3).toLowerCase()];
  if (month === undefined) return null;
  let offset = 0;
  if (zone) {
    const z = /^([+-])(\d{2})(\d{2})$/.exec(zone);
    if (z) offset = (z[1] === "-" ? -1 : 1) * (Number(z[2]) * 60 + Number(z[3]));
    else offset = ZONES[zone.toUpperCase()] ?? 0;
  }
  const ms = Date.UTC(year, month, day, hh, mm, ss) - offset * 60_000;
  return Number.isFinite(ms) ? ms : null;
}

/** RFC 5322 `Date:` value, e.g. `Wed, 10 Dec 2026 13:02:04 +0530 (IST)`. */
export function parseMailDate(value: string): number | null {
  const m =
    /(\d{1,2})\s+([A-Za-z]{3})[a-z]*\s+(\d{2,4})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\s*([+-]\d{4}|[A-Za-z]{1,5}))?/.exec(
      value
    );
  if (!m) return null;
  let year = Number(m[3]);
  if (m[3].length <= 2) year += year < 50 ? 2000 : 1900;
  return toEpoch(Number(m[1]), m[2], year, Number(m[4]), Number(m[5]), Number(m[6] ?? 0), m[7]);
}

/** IMAP INTERNALDATE, e.g. `10-Dec-2026 13:02:04 +0530`. */
export function parseInternalDate(value: string): number | null {
  const m = /^\s*(\d{1,2})-([A-Za-z]{3})-(\d{4}) (\d{2}):(\d{2}):(\d{2}) ([+-]\d{4})/.exec(value);
  if (!m) return null;
  return toEpoch(Number(m[1]), m[2], Number(m[3]), Number(m[4]), Number(m[5]), Number(m[6]), m[7]);
}

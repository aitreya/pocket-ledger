/**
 * Email HTML → plain text for the parser. Bank alert mails are HTML-only and
 * often malformed (missing <body>, stray closing tags, markup after </html>),
 * so this is a forgiving regex tokenizer rather than a DOM parser. Rows and
 * table cells become separate lines, so slice's label/value rows ("To" on one
 * line, the payee on the next) survive for rules to anchor on. Runs in JS so
 * the Jest fixtures exercise exactly what the device does.
 */

/** Elements whose start or end breaks the line. Everything else is inline. */
const BLOCK_TAGS = new Set([
  "address", "article", "aside", "blockquote", "br", "caption", "center",
  "dd", "div", "dl", "dt", "footer", "form", "h1", "h2", "h3", "h4", "h5",
  "h6", "header", "hr", "li", "main", "nav", "ol", "p", "pre", "section",
  "table", "tbody", "td", "tfoot", "th", "thead", "title", "tr", "ul",
]);

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ",
  rsquo: "\u2019", lsquo: "\u2018", rdquo: "\u201D", ldquo: "\u201C",
  ndash: "\u2013", mdash: "\u2014", bull: "\u2022", hellip: "\u2026",
  middot: "\u00B7", copy: "\u00A9", reg: "\u00AE", trade: "\u2122",
  rupee: "\u20B9", inr: "\u20B9", zwnj: "", zwj: "", shy: "",
};

const ZERO_WIDTH = /[\u00AD\u200B-\u200D\u2060\uFEFF]/g;

function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, code: string) => {
    if (code[0] === "#") {
      const n =
        code[1] === "x" || code[1] === "X"
          ? parseInt(code.slice(2), 16)
          : parseInt(code.slice(1), 10);
      if (!Number.isFinite(n) || n <= 0 || n > 0x10ffff) return whole;
      return String.fromCodePoint(n);
    }
    const named = NAMED_ENTITIES[code.toLowerCase()];
    return named ?? whole;
  });
}

/** Collapses runs of spaces, trims every line and drops empty ones. */
export function tidyText(s: string): string {
  return s
    .replace(/\r\n?/g, "\n")
    .replace(ZERO_WIDTH, "")
    .replace(/[ \t\f\v\u00A0]+/g, " ")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .join("\n");
}

export function htmlToText(html: string): string {
  let s = html
    .replace(/<!--[\s\S]*?(?:-->|$)/g, "")
    // <!DOCTYPE …>, <![CDATA[…]]> and <?xml …?> declarations.
    .replace(/<![^>]*>|<\?[^>]*>/g, "")
    .replace(/<(head|style|script|title)\b[\s\S]*?(?:<\/\1\s*>|$)/gi, "")
    // Source newlines are just formatting; only tags break lines.
    .replace(/\s+/g, " ");
  s = s.replace(/<\/?([a-zA-Z][a-zA-Z0-9]*)\b[^>]*>/g, (_t, name: string) =>
    BLOCK_TAGS.has(name.toLowerCase()) ? "\n" : ""
  );
  // A lone "<" that never formed a tag stays as text; any leftover tag debris
  // like "</>" goes.
  s = s.replace(/<\/?>/g, "");
  return tidyText(decodeEntities(s));
}

/**
 * The text the pipeline stores and parses for an email: the text/plain part
 * when the mail has a non-empty one, else the HTML converted.
 */
export function emailBodyText(parts: {
  html?: string | null;
  text?: string | null;
}): string {
  const plain = parts.text ? tidyText(parts.text) : "";
  if (plain) return plain;
  return parts.html ? htmlToText(parts.html) : "";
}

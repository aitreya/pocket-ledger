/**
 * IMAP response tokenizer (RFC 3501 §9 subset). Input is one untagged
 * response as the native transport returns it: text segments at even indexes
 * and, after a text segment ending in `{n}`, the literal at the odd index.
 *
 * Values: atoms and strings become `string`, `NIL` becomes `null`, and
 * parenthesised lists become arrays. Atoms keep bracketed sections whole, so
 * `BODY[]<0>` and `[UIDVALIDITY 12]` are single atoms.
 */
export type ImapValue = string | null | ImapValue[];

const LITERAL_AT_END = /^\{(\d+)\+?\}$/;

export function parseResponse(segments: string[]): ImapValue[] {
  const root: ImapValue[] = [];
  const stack: ImapValue[][] = [root];
  for (let s = 0; s < segments.length; s += 2) {
    const text = segments[s];
    let i = 0;
    while (i < text.length) {
      const ch = text[i];
      const top = stack[stack.length - 1];
      if (ch === " ") {
        i++;
      } else if (ch === "(") {
        const list: ImapValue[] = [];
        top.push(list);
        stack.push(list);
        i++;
      } else if (ch === ")") {
        if (stack.length > 1) stack.pop();
        i++;
      } else if (ch === '"') {
        let out = "";
        i++;
        while (i < text.length && text[i] !== '"') {
          if (text[i] === "\\" && i + 1 < text.length) i++;
          out += text[i];
          i++;
        }
        i++; // closing quote
        top.push(out);
      } else if (ch === "{" && LITERAL_AT_END.test(text.slice(i))) {
        top.push(segments[s + 1] ?? "");
        i = text.length;
      } else {
        let j = i;
        let depth = 0;
        while (j < text.length) {
          const c = text[j];
          if (c === "[") depth++;
          else if (c === "]") depth = Math.max(0, depth - 1);
          else if (depth === 0 && (c === " " || c === "(" || c === ")")) break;
          j++;
        }
        const atom = text.slice(i, j);
        top.push(atom.toUpperCase() === "NIL" ? null : atom);
        i = j;
      }
    }
  }
  return root;
}

/** Quotes a string for a command. Only printable ASCII is allowed. */
export function quote(value: string): string {
  if (!/^[\x20-\x7e]*$/.test(value)) {
    throw new Error("Only plain ASCII characters are supported here.");
  }
  return `"${value.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
}

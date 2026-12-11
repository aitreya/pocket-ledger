/// <reference types="jest" />
import { parseResponse, quote } from "../tokenize";
import { fromCriteria, fromTerms, imapDate, searchCriteria } from "../search";

describe("parseResponse", () => {
  it("parses LIST with flags, delimiter and a quoted name", () => {
    expect(parseResponse(['* LIST (\\HasNoChildren \\All) "/" "[Gmail]/All Mail"'])).toEqual([
      "*",
      "LIST",
      ["\\HasNoChildren", "\\All"],
      "/",
      "[Gmail]/All Mail",
    ]);
  });

  it("keeps bracketed sections in one atom and maps NIL", () => {
    expect(parseResponse(["* OK [UIDVALIDITY 12] UIDs valid"])).toEqual([
      "*",
      "OK",
      "[UIDVALIDITY 12]",
      "UIDs",
      "valid",
    ]);
    expect(parseResponse(['* LIST (\\Noselect) NIL ""'])).toEqual(["*", "LIST", ["\\Noselect"], null, ""]);
  });

  it("unescapes quoted strings", () => {
    expect(parseResponse(['* X "a \\"b\\" \\\\ c"'])).toEqual(["*", "X", 'a "b" \\ c']);
  });

  it("substitutes literals and keeps nesting across segments", () => {
    const tokens = parseResponse([
      '* 3 FETCH (UID 9 INTERNALDATE "10-Dec-2026 13:02:04 +0530" BODY[]<0> {11}',
      "Hello)\r\n(x",
      ")",
    ]);
    expect(tokens).toEqual([
      "*",
      "3",
      "FETCH",
      ["UID", "9", "INTERNALDATE", "10-Dec-2026 13:02:04 +0530", "BODY[]<0>", "Hello)\r\n(x"],
    ]);
  });

  it("handles a literal used as a mailbox name", () => {
    expect(parseResponse(['* LIST (\\All) "/" {8}', "All Mail", ""])).toEqual([
      "*",
      "LIST",
      ["\\All"],
      "/",
      "All Mail",
    ]);
  });
});

describe("quote", () => {
  it("escapes quotes and backslashes", () => {
    expect(quote('a"b\\c')).toBe('"a\\"b\\\\c"');
  });
  it("rejects non-ASCII and control characters", () => {
    expect(() => quote("pässword")).toThrow();
    expect(() => quote("a\r\nb")).toThrow();
  });
});

describe("search criteria", () => {
  it("reduces glob patterns to their longest literal piece", () => {
    expect(fromTerms(["*@hdfcbank.bank.in", "alerts@yes.bank.in"])).toEqual([
      "@hdfcbank.bank.in",
      "alerts@yes.bank.in",
    ]);
  });

  it("drops terms that contain a shorter term, duplicates, and too-short pieces", () => {
    expect(
      fromTerms(["alerts@hdfcbank.bank.in", "*@hdfcbank.bank.in", "ALERTS@hdfcbank.bank.in", "*in*", "*"])
    ).toEqual(["@hdfcbank.bank.in"]);
  });

  it("builds a prefix OR tree", () => {
    expect(fromCriteria(["a@x.in"])).toBe('FROM "a@x.in"');
    expect(fromCriteria(["a@x.in", "b@y.in", "c@z.in"])).toBe(
      'OR FROM "a@x.in" OR FROM "b@y.in" FROM "c@z.in"'
    );
    expect(() => fromCriteria([])).toThrow();
  });

  it("combines UID range, date and senders", () => {
    const since = new Date(2026, 11, 3, 15, 0).getTime();
    expect(imapDate(since)).toBe("3-Dec-2026");
    expect(searchCriteria({ terms: ["a@x.in", "b@y.in"], minUid: 42, since })).toBe(
      'UID 42:* SINCE 3-Dec-2026 OR FROM "a@x.in" FROM "b@y.in"'
    );
  });
});

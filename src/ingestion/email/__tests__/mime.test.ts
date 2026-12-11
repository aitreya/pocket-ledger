/// <reference types="jest" />
import { emailBodyText } from "../htmlToText";
import {
  decodeBase64,
  decodeHeader,
  decodeQuotedPrintable,
  decodeUtf8,
  parseEmail,
  parseInternalDate,
  parseMailDate,
} from "../mime";
import { allFixtures, loadFixtureBytes } from "./fixtures";

/** UTF-8 encode to a binary string (what the wire carries). */
const utf8 = (s: string) => unescape(encodeURIComponent(s));
const b64 = (bin: string) => Buffer.from(bin, "latin1").toString("base64");
declare const Buffer: {
  from(s: string, enc: string): { toString(enc: string): string };
};

describe("parseEmail on every fixture (as raw bytes)", () => {
  for (const f of allFixtures()) {
    it(`${f.file} decodes to the same text as the phase 1 loader`, () => {
      const mail = parseEmail(loadFixtureBytes(f.file));
      expect(mail.from).toBe(f.from);
      // Header decoding collapses runs of spaces (H5 has two after the emoji).
      expect(mail.subject).toBe(f.subject.replace(/\s+/g, " "));
      expect(mail.date).toBe(f.date);
      expect(emailBodyText({ html: mail.html, text: mail.text })).toBe(f.text);
    });
  }
});

describe("multipart", () => {
  const base = [
    "From: =?UTF-8?B?" + b64(utf8("HDFC Bank ✓")) + "?= <alerts@hdfcbank.bank.in>",
    "Subject: =?utf-8?Q?=E2=9D=97_You_have_done?=  =?utf-8?Q?_a_UPI_txn?=",
    "Date: Tue, 16 Nov 2026 09:49:00 +0530",
    "MIME-Version: 1.0",
  ];

  it("takes text/plain and text/html from multipart/alternative inside multipart/mixed, skipping attachments", () => {
    const raw = [
      ...base,
      'Content-Type: multipart/mixed; boundary="outer"',
      "",
      "preamble",
      "--outer",
      'Content-Type: multipart/alternative; boundary="inner"',
      "",
      "--inner",
      "Content-Type: text/plain; charset=utf-8",
      "Content-Transfer-Encoding: quoted-printable",
      "",
      "Rs.500 debited =E2=82=B9 soft=",
      "break",
      "--inner",
      "Content-Type: text/html; charset=utf-8",
      "Content-Transfer-Encoding: base64",
      "",
      b64(utf8("<p>Rs.500 ₹</p>")),
      "--inner--",
      "--outer",
      "Content-Type: application/pdf",
      'Content-Disposition: attachment; filename="statement.pdf"',
      "Content-Transfer-Encoding: base64",
      "",
      "JVBERi0xLjQK",
      "--outer--",
      "",
    ].join("\r\n");
    const mail = parseEmail(raw);
    expect(mail.from).toBe("HDFC Bank ✓ <alerts@hdfcbank.bank.in>");
    expect(mail.subject).toBe("❗ You have done a UPI txn");
    expect(mail.date).toBe(Date.parse("2026-11-16T09:49:00+05:30"));
    expect(mail.text).toBe("Rs.500 debited ₹ softbreak");
    expect(mail.html).toBe("<p>Rs.500 ₹</p>");
  });

  it("skips a text/html attachment", () => {
    const raw = [
      ...base,
      "Content-Type: multipart/mixed; boundary=b",
      "",
      "--b",
      "Content-Type: text/html",
      "Content-Disposition: attachment; filename=x.html",
      "",
      "<p>attached</p>",
      "--b",
      "Content-Type: text/html; charset=us-ascii",
      "",
      "<p>body</p>",
      "--b--",
    ].join("\r\n");
    expect(parseEmail(raw).html).toBe("<p>body</p>");
  });

  it("survives a message truncated mid-part (partial FETCH)", () => {
    const raw = [
      ...base,
      "Content-Type: multipart/alternative; boundary=b",
      "",
      "--b",
      "Content-Type: text/html; charset=utf-8",
      "",
      "<p>Rs.250 spent</p>",
      "--b",
      "Content-Type: image/png",
      "",
      "iVBORw0KGgo",
    ].join("\r\n");
    expect(parseEmail(raw).html).toBe("<p>Rs.250 spent</p>");
  });

  it("reads Windows-1252 and Latin-1 bodies", () => {
    const raw = (cs: string, body: string) =>
      [...base, `Content-Type: text/plain; charset=${cs}`, "", body].join("\r\n");
    expect(parseEmail(raw("windows-1252", "\x93Rs.10\x94 \x80")).text).toBe("“Rs.10” €");
    expect(parseEmail(raw("iso-8859-1", "caf\xe9")).text).toBe("café");
  });

  it("defaults to text/plain when there is no Content-Type", () => {
    const mail = parseEmail(["From: a@b.in", "Subject: hi", "", "Rs.1 debited"].join("\r\n"));
    expect(mail.text).toBe("Rs.1 debited");
    expect(mail.html).toBeNull();
  });
});

describe("decoders", () => {
  it("decodes base64 leniently", () => {
    expect(decodeBase64("SGVs\r\nbG8=")).toBe("Hello");
    expect(decodeBase64("SGVsbG8")).toBe("Hello");
  });

  it("decodes quoted-printable", () => {
    expect(decodeQuotedPrintable("a=3Db=\nc =C3=A9")).toBe("a=bc \xc3\xa9");
  });

  it("decodes UTF-8 including astral characters, and replaces invalid bytes", () => {
    expect(decodeUtf8(utf8("₹ 😀 ok"))).toBe("₹ 😀 ok");
    expect(decodeUtf8("a\xffb\xc3")).toBe("a\ufffdb\ufffd");
  });

  it("decodes RFC 2047 words and raw 8-bit headers", () => {
    expect(decodeHeader("=?UTF-8?Q?Rs=2E250_spent?= on card")).toBe("Rs.250 spent on card");
    expect(decodeHeader("=?iso-8859-1?q?caf=E9?=")).toBe("café");
    expect(decodeHeader(utf8("₹250 spent"))).toBe("₹250 spent");
    expect(decodeHeader("plain subject")).toBe("plain subject");
  });
});

describe("dates", () => {
  it("parses RFC 5322 dates with offsets, zone names and comments", () => {
    expect(parseMailDate("Wed, 10 Dec 2026 13:02:04 +0530 (IST)")).toBe(
      Date.parse("2026-12-10T13:02:04+05:30")
    );
    expect(parseMailDate("10 Dec 2026 07:32:04 GMT")).toBe(Date.parse("2026-12-10T07:32:04Z"));
    expect(parseMailDate("Thu, 3 Dec 26 9:05 -0800")).toBe(Date.parse("2026-12-03T09:05:00-08:00"));
    expect(parseMailDate("garbage")).toBeNull();
  });

  it("parses INTERNALDATE", () => {
    expect(parseInternalDate("10-Dec-2026 13:02:04 +0530")).toBe(Date.parse("2026-12-10T13:02:04+05:30"));
    expect(parseInternalDate(" 3-Dec-2026 01:00:00 +0000")).toBe(Date.parse("2026-12-03T01:00:00Z"));
    expect(parseInternalDate("nope")).toBeNull();
  });
});

import { emailBodyText } from "@/ingestion/email/htmlToText";
import { senderAddress } from "@/ingestion/email/address";

// The project has no Node type definitions (it targets React Native), so the
// two Node modules the loader needs are typed by hand. Jest runs under Node.
/* eslint-disable @typescript-eslint/no-require-imports */
const { readdirSync, readFileSync } = require("fs") as {
  readdirSync(dir: string): string[];
  readFileSync(file: string, encoding: "utf8" | "latin1"): string;
};
const { join } = require("path") as { join(...parts: string[]): string };
/* eslint-enable @typescript-eslint/no-require-imports */
declare const __dirname: string;

/**
 * Loads the sanitized `.eml` fixtures (catalog §7). They are single-part
 * `text/html; charset=utf-8` with 8-bit bodies, so a header split is all the
 * MIME handling needed here; real MIME decoding belongs to the phase 2 source.
 */
export const FIXTURE_DIR = join(
  __dirname,
  "../../rules/__tests__/fixtures/email"
);

export interface EmailFixture {
  file: string;
  /** X-Fixture-Template, e.g. "H1", "N" for negatives. */
  template: string;
  from: string;
  sender: string;
  subject: string;
  date: number;
  html: string;
  text: string;
}

export function loadFixture(file: string): EmailFixture {
  const raw = readFileSync(join(FIXTURE_DIR, file), "utf8").replace(/\r\n/g, "\n");
  const split = raw.indexOf("\n\n");
  const head = raw.slice(0, split).replace(/\n[ \t]+/g, " ");
  const html = raw.slice(split + 2);
  const headers: Record<string, string> = {};
  for (const line of head.split("\n")) {
    const i = line.indexOf(":");
    if (i > 0) headers[line.slice(0, i).trim().toLowerCase()] = line.slice(i + 1).trim();
  }
  return {
    file,
    template: headers["x-fixture-template"] ?? "",
    from: headers.from ?? "",
    sender: senderAddress(headers.from ?? ""),
    subject: headers.subject ?? "",
    date: Date.parse(headers.date ?? ""),
    html,
    text: emailBodyText({ html }),
  };
}

export function allFixtures(): EmailFixture[] {
  return readdirSync(FIXTURE_DIR)
    .filter((f) => f.endsWith(".eml"))
    .sort()
    .map(loadFixture);
}

/**
 * The fixture as the native IMAP transport delivers it: CRLF line endings and
 * one char per byte (ISO-8859-1), so multi-byte UTF-8 is still undecoded.
 */
export function loadFixtureBytes(file: string): string {
  return readFileSync(join(FIXTURE_DIR, file), "latin1").replace(/\r?\n/g, "\r\n");
}

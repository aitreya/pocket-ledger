import type { ImapResult, ImapTransport } from "../transport";

export interface FakeMail {
  uid: number;
  /** Raw RFC 822 source, ISO-8859-1 (one char per byte). */
  raw: string;
  /** Epoch ms used for SINCE and INTERNALDATE. */
  date: number;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function unquote(s: string): string {
  return s.replace(/\\(.)/g, "$1");
}

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * A scripted IMAP server behind the transport interface, answering only the
 * commands the client is allowed to send, in the native module's segment
 * format. Mimics Gmail: `\All` special-use folder, `UID n:*` always includes
 * the newest message, substring `FROM` matching.
 */
export class FakeImapServer implements ImapTransport {
  user = "me@example.com";
  password = "abcdefghijklmnop";
  uidValidity = 7;
  /** When set, EXAMINE omits UIDNEXT (some non-Gmail servers). */
  omitUidNext = false;
  mailboxes = [
    { name: "INBOX", attrs: ["\\HasNoChildren"] },
    { name: "[Gmail]/All Mail", attrs: ["\\All", "\\HasNoChildren"] },
    { name: "[Gmail]/Sent Mail", attrs: ["\\HasNoChildren", "\\Sent"] },
  ];
  mails: FakeMail[] = [];
  /** Every command received, in order (LOGIN included, for redaction checks). */
  commands: string[] = [];
  connects = 0;
  closes = 0;
  connected = false;
  failConnect: { code: string; message: string } | null = null;

  add(raw: string, date: number): FakeMail {
    const uid = (this.mails.at(-1)?.uid ?? 100) + 1;
    const mail = { uid, raw, date };
    this.mails.push(mail);
    return mail;
  }

  get uidNext(): number {
    return (this.mails.at(-1)?.uid ?? 100) + 1;
  }

  async connect(): Promise<string> {
    this.connects++;
    if (this.failConnect) {
      throw Object.assign(new Error(this.failConnect.message), { code: this.failConnect.code });
    }
    this.connected = true;
    return "* OK Gimap ready";
  }

  async close(): Promise<void> {
    this.closes++;
    this.connected = false;
  }

  async command(cmd: string): Promise<ImapResult> {
    if (!this.connected) {
      throw Object.assign(new Error("Not connected"), { code: "ERR_IMAP_CLOSED" });
    }
    this.commands.push(cmd);
    const ok = (responses: string[][] = []): ImapResult => ({ status: "OK", text: "Success", responses });

    const login = /^LOGIN "((?:[^"\\]|\\.)*)" "((?:[^"\\]|\\.)*)"$/.exec(cmd);
    if (login) {
      if (unquote(login[1]) === this.user && unquote(login[2]) === this.password) return ok();
      return { status: "NO", text: "[AUTHENTICATIONFAILED] Invalid credentials (Failure)", responses: [] };
    }
    if (cmd === 'LIST "" "*"') {
      return ok(this.mailboxes.map((m) => [`* LIST (${m.attrs.join(" ")}) "/" "${m.name}"`]));
    }
    const examine = /^EXAMINE "(.*)"$/.exec(cmd);
    if (examine) {
      if (!this.mailboxes.some((m) => m.name === unquote(examine[1]))) {
        return { status: "NO", text: "Unknown mailbox", responses: [] };
      }
      const responses = [
        ["* FLAGS (\\Answered \\Flagged \\Draft \\Deleted \\Seen)"],
        [`* OK [UIDVALIDITY ${this.uidValidity}] UIDs valid.`],
        [`* ${this.mails.length} EXISTS`],
        ["* 0 RECENT"],
      ];
      if (!this.omitUidNext) responses.push([`* OK [UIDNEXT ${this.uidNext}] Predicted next UID.`]);
      return { status: "OK", text: "[READ-ONLY] All Mail selected. (Success)", responses };
    }
    if (cmd.startsWith("UID SEARCH ")) return ok([[`* SEARCH ${this.search(cmd).join(" ")}`.trimEnd()]]);
    if (cmd === "UID FETCH * (UID)") {
      const last = this.mails.at(-1);
      return ok(last ? [[`* ${this.mails.length} FETCH (UID ${last.uid})`]] : []);
    }
    const fetch = /^UID FETCH ([\d,]+) \(UID INTERNALDATE BODY\.PEEK\[\]<0\.(\d+)>\)$/.exec(cmd);
    if (fetch) {
      const wanted = new Set(fetch[1].split(",").map(Number));
      const max = Number(fetch[2]);
      const responses: string[][] = [];
      this.mails.forEach((m, i) => {
        if (!wanted.has(m.uid)) return;
        const body = m.raw.slice(0, max);
        responses.push([
          `* ${i + 1} FETCH (UID ${m.uid} INTERNALDATE "${internalDate(m.date)}" BODY[]<0> {${body.length}}`,
          body,
          ")",
        ]);
      });
      return ok(responses);
    }
    if (cmd === "LOGOUT") return ok([["* BYE LOGOUT Requested"]]);
    return { status: "BAD", text: "Unknown command", responses: [] };
  }

  private search(cmd: string): number[] {
    const range = /UID (\d+):\*/.exec(cmd);
    const since = /SINCE (\d{1,2})-([A-Za-z]{3})-(\d{4})/.exec(cmd);
    const terms = [...cmd.matchAll(/FROM "((?:[^"\\]|\\.)*)"/g)].map((m) => unquote(m[1]).toLowerCase());
    const sinceMs = since
      ? new Date(Number(since[3]), MONTHS.indexOf(since[2]), Number(since[1])).getTime()
      : null;
    const last = this.mails.at(-1);
    return this.mails
      .filter((m) => {
        // Gmail: `n:*` matches the newest message even when its UID < n.
        if (range && m.uid < Number(range[1]) && m !== last) return false;
        if (sinceMs != null && m.date < sinceMs) return false;
        const from = (/^From:(.*)$/im.exec(m.raw)?.[1] ?? "").toLowerCase();
        return terms.length === 0 || terms.some((t) => from.includes(t));
      })
      .map((m) => m.uid);
  }
}

function internalDate(ms: number): string {
  const d = new Date(ms);
  return `${pad(d.getUTCDate())}-${MONTHS[d.getUTCMonth()]}-${d.getUTCFullYear()} ${pad(
    d.getUTCHours()
  )}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())} +0000`;
}

/** A minimal raw email (CRLF, ASCII) for volume tests. */
export function simpleMail(from: string, subject: string, body: string, date: number): string {
  return [
    `From: ${from}`,
    "To: user@example.com",
    `Subject: ${subject}`,
    `Date: ${new Date(date).toUTCString().replace("GMT", "+0000")}`,
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=us-ascii",
    "",
    body,
    "",
  ].join("\r\n");
}

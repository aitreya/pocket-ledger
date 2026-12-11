import { parseResponse, quote, type ImapValue } from "./tokenize";
import type { ImapResult, ImapTransport } from "./transport";

export type ImapErrorKind =
  | "AUTH"
  | "CONNECT"
  | "TLS"
  | "TIMEOUT"
  | "NETWORK"
  | "SERVER"
  | "UNAVAILABLE";

/** A failure with a message that is safe to show (never contains the password). */
export class ImapError extends Error {
  constructor(
    public readonly kind: ImapErrorKind,
    message: string
  ) {
    super(message);
    this.name = "ImapError";
  }
}

const NATIVE_KINDS: Record<string, ImapErrorKind> = {
  ERR_IMAP_CONNECT: "CONNECT",
  ERR_IMAP_TLS: "TLS",
  ERR_IMAP_TIMEOUT: "TIMEOUT",
  ERR_IMAP_IO: "NETWORK",
  ERR_IMAP_CLOSED: "NETWORK",
  ERR_IMAP_TOO_LARGE: "SERVER",
  ERR_IMAP_PROTOCOL: "SERVER",
};

/** Maps a native rejection to an ImapError. Native messages never carry commands. */
export function fromNativeError(e: unknown): ImapError {
  if (e instanceof ImapError) return e;
  const code = (e as { code?: unknown } | null)?.code;
  const message = e instanceof Error ? e.message : "Email sync failed.";
  const kind = typeof code === "string" ? NATIVE_KINDS[code] : undefined;
  return new ImapError(kind ?? "UNAVAILABLE", message);
}

export interface MailboxInfo {
  uidValidity: number;
  uidNext: number;
  exists: number;
}

export interface FetchedRaw {
  uid: number;
  internalDate: string | null;
  /** RFC 822 source, ISO-8859-1 (one char per byte), possibly truncated. */
  raw: string;
}

const firstText = (segments: string[]) => segments[0] ?? "";

/**
 * Read-only IMAP client. The only commands it can send are LOGIN, LIST,
 * EXAMINE, UID SEARCH, UID FETCH with BODY.PEEK, and LOGOUT: nothing that
 * changes flags or moves mail.
 */
export class ImapClient {
  constructor(private readonly transport: ImapTransport) {}

  async open(host: string, port: number, timeoutMs = 30_000): Promise<void> {
    try {
      await this.transport.connect(host, port, timeoutMs);
    } catch (e) {
      throw fromNativeError(e);
    }
  }

  private async run(cmd: string, verb: string): Promise<ImapResult> {
    let result: ImapResult;
    try {
      result = await this.transport.command(cmd);
    } catch (e) {
      throw fromNativeError(e);
    }
    if (result.status !== "OK") {
      throw new ImapError("SERVER", `${verb} failed: ${result.text || result.status}`);
    }
    return result;
  }

  async login(user: string, password: string): Promise<void> {
    let cmd: string;
    try {
      cmd = `LOGIN ${quote(user)} ${quote(password)}`;
    } catch {
      throw new ImapError("AUTH", "The address and password may only use plain ASCII characters.");
    }
    let result: ImapResult;
    try {
      result = await this.transport.command(cmd);
    } catch (e) {
      throw fromNativeError(e);
    }
    if (result.status !== "OK") {
      // Server text ("[AUTHENTICATIONFAILED] Invalid credentials") never
      // echoes the password; drop the response code for display.
      const text = result.text.replace(/^\[[^\]]*\]\s*/, "").trim();
      throw new ImapError("AUTH", text || "The mail server rejected the sign-in.");
    }
  }

  /** The `\All` mailbox (Gmail's All Mail under any locale), else INBOX. */
  async findAllMailbox(): Promise<string> {
    const result = await this.run('LIST "" "*"', "LIST");
    for (const segments of result.responses) {
      const [star, type, attrs, , name] = parseResponse(segments);
      if (star !== "*" || typeof type !== "string" || type.toUpperCase() !== "LIST") continue;
      if (!Array.isArray(attrs) || typeof name !== "string") continue;
      if (attrs.some((a) => typeof a === "string" && a.toLowerCase() === "\\all")) return name;
    }
    return "INBOX";
  }

  /** Read-only open (never SELECT, so nothing can be marked read). */
  async examine(mailbox: string): Promise<MailboxInfo> {
    const result = await this.run(`EXAMINE ${quote(mailbox)}`, "EXAMINE");
    let uidValidity: number | null = null;
    let uidNext: number | null = null;
    let exists = 0;
    for (const segments of result.responses) {
      const text = firstText(segments);
      const v = /\[UIDVALIDITY (\d+)\]/i.exec(text);
      if (v) uidValidity = Number(v[1]);
      const n = /\[UIDNEXT (\d+)\]/i.exec(text);
      if (n) uidNext = Number(n[1]);
      const e = /^\* (\d+) EXISTS/i.exec(text);
      if (e) exists = Number(e[1]);
    }
    if (uidValidity == null) {
      throw new ImapError("SERVER", "The mail server didn't report UIDVALIDITY.");
    }
    if (uidNext == null) uidNext = exists === 0 ? 1 : (await this.lastUid()) + 1;
    return { uidValidity, uidNext, exists };
  }

  private async lastUid(): Promise<number> {
    const result = await this.run("UID FETCH * (UID)", "FETCH");
    let max = 0;
    for (const segments of result.responses) {
      for (const item of fetchItems(segments)) {
        if (item.UID) max = Math.max(max, Number(item.UID));
      }
    }
    return max;
  }

  async searchUids(criteria: string): Promise<number[]> {
    const result = await this.run(`UID SEARCH ${criteria}`, "SEARCH");
    const uids = new Set<number>();
    for (const segments of result.responses) {
      const m = /^\* SEARCH\b(.*)$/i.exec(firstText(segments));
      if (!m) continue;
      for (const tok of m[1].trim().split(/\s+/)) {
        const n = Number(tok);
        if (Number.isInteger(n) && n > 0) uids.add(n);
      }
    }
    return [...uids].sort((a, b) => a - b);
  }

  /** Fetches the first `maxBytes` of each message without setting \Seen. */
  async fetchRaw(uids: number[], maxBytes: number): Promise<FetchedRaw[]> {
    if (uids.length === 0) return [];
    const result = await this.run(
      `UID FETCH ${uids.join(",")} (UID INTERNALDATE BODY.PEEK[]<0.${maxBytes}>)`,
      "FETCH"
    );
    const out: FetchedRaw[] = [];
    for (const segments of result.responses) {
      for (const item of fetchItems(segments)) {
        const uid = Number(item.UID);
        const bodyKey = Object.keys(item).find((k) => k.startsWith("BODY[]"));
        const raw = bodyKey ? item[bodyKey] : null;
        if (!Number.isInteger(uid) || typeof raw !== "string") continue;
        const date = item.INTERNALDATE;
        out.push({ uid, internalDate: typeof date === "string" ? date : null, raw });
      }
    }
    return out.sort((a, b) => a.uid - b.uid);
  }

  /** Best-effort LOGOUT, then always closes the socket. */
  async logout(): Promise<void> {
    try {
      await this.transport.command("LOGOUT");
    } catch {
      // Closing anyway.
    }
    try {
      await this.transport.close();
    } catch {
      // Already closed.
    }
  }
}

/** `* 3 FETCH (UID 9 BODY[]<0> "...")` → `[{ UID: "9", "BODY[]<0>": "..." }]`. */
function fetchItems(segments: string[]): Record<string, ImapValue>[] {
  const tokens = parseResponse(segments);
  const [star, , type, list] = tokens;
  if (star !== "*" || typeof type !== "string" || type.toUpperCase() !== "FETCH") return [];
  if (!Array.isArray(list)) return [];
  const item: Record<string, ImapValue> = {};
  for (let i = 0; i + 1 < list.length; i += 2) {
    const key = list[i];
    if (typeof key === "string") item[key.toUpperCase()] = list[i + 1];
  }
  return [item];
}

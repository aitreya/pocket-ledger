/// <reference types="jest" />
import { ImapError } from "../imap/client";
import { probeAccount, syncMailbox, SYNC_LIMITS, type SyncInput } from "../sync";
import { FakeImapServer, simpleMail } from "../imap/__tests__/fakeServer";
import { loadFixture, loadFixtureBytes } from "./fixtures";

const DAY = 24 * 60 * 60 * 1000;
const NOW = new Date("2026-12-10T12:00:00Z").getTime();
const ACCOUNT = { host: "imap.gmail.com", port: 993, user: "me@example.com" };
const BANKS = ["alerts@hdfcbank.bank.in", "noreply@slice.bank.in"];

let seq = 0;
function input(server: FakeImapServer, over: Partial<SyncInput> = {}): SyncInput {
  return {
    transport: server,
    account: ACCOUNT,
    password: server.password,
    bookmark: { uidValidity: server.uidValidity, lastUid: server.uidNext - 1 },
    senderPatterns: BANKS,
    now: NOW,
    newId: () => `m${++seq}`,
    ...over,
  };
}

function bank(server: FakeImapServer, n: number, date = NOW - DAY) {
  return server.add(simpleMail("HDFC Bank InstaAlerts <alerts@hdfcbank.bank.in>", `Alert ${n}`, `Rs.${n} debited`, date), date);
}
function other(server: FakeImapServer, date = NOW - DAY) {
  return server.add(simpleMail("Newsletter <news@shop.example>", "Sale", "50% off", date), date);
}

const sent = (server: FakeImapServer) => server.commands.filter((c) => !c.startsWith("LOGIN"));

describe("probeAccount", () => {
  it("signs in, picks the \\All folder read-only, and pins the bookmark to the newest UID", async () => {
    const server = new FakeImapServer();
    bank(server, 1);
    other(server);
    const result = await probeAccount(server, ACCOUNT, server.password);
    expect(result).toEqual({
      mailbox: "[Gmail]/All Mail",
      bookmark: { uidValidity: 7, lastUid: server.uidNext - 1 },
    });
    expect(sent(server)).toEqual(['LIST "" "*"', 'EXAMINE "[Gmail]/All Mail"', "LOGOUT"]);
    expect(server.closes).toBe(1);
  });

  it("rejects a wrong password as AUTH without echoing it, and still closes the socket", async () => {
    const server = new FakeImapServer();
    const err = await probeAccount(server, ACCOUNT, "wrong-password-123").catch((e) => e);
    expect(err).toBeInstanceOf(ImapError);
    expect(err.kind).toBe("AUTH");
    expect(err.message).toBe("Invalid credentials (Failure)");
    expect(err.message).not.toContain("wrong-password-123");
    expect(server.closes).toBe(1);
  });

  it("refuses non-ASCII credentials before sending anything", async () => {
    const server = new FakeImapServer();
    const err = await probeAccount(server, ACCOUNT, "pässwörd").catch((e) => e);
    expect(err.kind).toBe("AUTH");
    expect(server.commands.some((c) => c.startsWith("LOGIN"))).toBe(false);
  });

  it("maps native connection errors", async () => {
    const server = new FakeImapServer();
    server.failConnect = { code: "ERR_IMAP_TIMEOUT", message: "The mail server did not respond in time" };
    const err = await probeAccount(server, ACCOUNT, server.password).catch((e) => e);
    expect(err).toBeInstanceOf(ImapError);
    expect(err.kind).toBe("TIMEOUT");
  });

  it("falls back to INBOX without a \\All folder, and to UID FETCH * without UIDNEXT", async () => {
    const server = new FakeImapServer();
    server.mailboxes = [{ name: "INBOX", attrs: ["\\HasNoChildren"] }];
    server.omitUidNext = true;
    bank(server, 1);
    const result = await probeAccount(server, ACCOUNT, server.password);
    expect(result.mailbox).toBe("INBOX");
    expect(result.bookmark.lastUid).toBe(server.mails[0].uid);
    expect(sent(server)).toContain("UID FETCH * (UID)");
  });
});

describe("syncMailbox", () => {
  it("right after connecting (no bookmark) fetches nothing and pins to the newest UID", async () => {
    const server = new FakeImapServer();
    bank(server, 1);
    const result = await syncMailbox(input(server, { bookmark: null }));
    expect(result.messages).toEqual([]);
    expect(result.bookmark).toEqual({ uidValidity: 7, lastUid: server.mails[0].uid });
    expect(sent(server).some((c) => c.startsWith("UID FETCH"))).toBe(false);
  });

  it("fetches only new bank mail, read-only, and turns it into pipeline messages", async () => {
    const server = new FakeImapServer();
    bank(server, 1);
    const bookmark = { uidValidity: 7, lastUid: server.uidNext - 1 };
    const fresh = bank(server, 2, NOW - 60_000);
    other(server);
    const result = await syncMailbox(input(server, { bookmark }));

    expect(result.messages).toEqual([
      {
        id: expect.any(String),
        source: "email-imap",
        sender: "alerts@hdfcbank.bank.in",
        subject: "Alert 2",
        body: "Rs.2 debited",
        receivedAt: Math.floor((NOW - 60_000) / 1000) * 1000,
      },
    ]);
    expect(result.bookmark).toEqual({ uidValidity: 7, lastUid: server.uidNext - 1 });
    expect(result.more).toBe(false);
    expect(sent(server)).toContain(
      `UID SEARCH UID ${bookmark.lastUid + 1}:* OR FROM "alerts@hdfcbank.bank.in" FROM "noreply@slice.bank.in"`
    );
    expect(sent(server)).toContain(
      `UID FETCH ${fresh.uid} (UID INTERNALDATE BODY.PEEK[]<0.${SYNC_LIMITS.maxBytesPerMessage}>)`
    );
    // Nothing that could change the mailbox.
    for (const c of server.commands) expect(c).not.toMatch(/^(SELECT|STORE|UID STORE|COPY|EXPUNGE|UID FETCH .*BODY\[)/);
  });

  it("ignores the `n:*` echo of the newest message", async () => {
    const server = new FakeImapServer();
    bank(server, 1);
    const result = await syncMailbox(input(server));
    expect(result.messages).toEqual([]);
    expect(sent(server).some((c) => c.startsWith("UID FETCH"))).toBe(false);
  });

  it("caps a sync at maxNewMessages, advancing the bookmark so the next sync continues", async () => {
    const server = new FakeImapServer();
    const bookmark = { uidValidity: 7, lastUid: server.uidNext - 1 };
    const total = SYNC_LIMITS.maxNewMessages + 5;
    for (let i = 1; i <= total; i++) bank(server, i);

    const first = await syncMailbox(input(server, { bookmark }));
    expect(first.messages).toHaveLength(SYNC_LIMITS.maxNewMessages);
    expect(first.more).toBe(true);
    expect(first.bookmark.lastUid).toBe(server.mails[SYNC_LIMITS.maxNewMessages - 1].uid);
    const fetches = sent(server).filter((c) => c.startsWith("UID FETCH")).length;
    expect(fetches).toBe(Math.ceil(SYNC_LIMITS.maxNewMessages / SYNC_LIMITS.fetchChunk));

    const second = await syncMailbox(input(server, { bookmark: first.bookmark }));
    expect(second.messages.map((m) => m.subject)).toEqual(
      Array.from({ length: 5 }, (_, i) => `Alert ${SYNC_LIMITS.maxNewMessages + i + 1}`)
    );
    expect(second.more).toBe(false);
  });

  it("re-scans by date when UIDVALIDITY changed", async () => {
    const server = new FakeImapServer();
    bank(server, 1, NOW - 10 * DAY);
    bank(server, 2, NOW - 2 * 60_000);
    const result = await syncMailbox(
      input(server, { bookmark: { uidValidity: 3, lastUid: 999 }, lastSyncAt: NOW - 60 * 60_000 })
    );
    expect(result.messages.map((m) => m.subject)).toEqual(["Alert 2"]);
    expect(result.bookmark).toEqual({ uidValidity: 7, lastUid: server.uidNext - 1 });
    expect(sent(server).find((c) => c.startsWith("UID SEARCH"))).toMatch(/^UID SEARCH SINCE /);
  });

  it("runs a one-off backfill search for older mail", async () => {
    const server = new FakeImapServer();
    bank(server, 1, NOW - 40 * DAY);
    bank(server, 2, NOW - 5 * DAY);
    other(server, NOW - 5 * DAY);
    bank(server, 3, NOW - DAY);
    const result = await syncMailbox(input(server, { backfillSince: NOW - 7 * DAY }));
    expect(result.messages.map((m) => m.subject)).toEqual(["Alert 2", "Alert 3"]);
    expect(result.bookmark.lastUid).toBe(server.uidNext - 1);
  });

  it("keeps the old position when no sender patterns are usable", async () => {
    const server = new FakeImapServer();
    bank(server, 1);
    const bookmark = { uidValidity: 7, lastUid: server.uidNext - 1 };
    bank(server, 2);
    const result = await syncMailbox(input(server, { bookmark, senderPatterns: ["*"] }));
    expect(result.messages).toEqual([]);
    expect(result.bookmark).toEqual(bookmark);
  });

  it("decodes a real fixture end to end (bytes → MIME → text)", async () => {
    const server = new FakeImapServer();
    const bookmark = { uidValidity: 7, lastUid: server.uidNext - 1 };
    const fixture = loadFixture("S1-slice-cc-upi-spend.eml");
    server.add(loadFixtureBytes(fixture.file), fixture.date);
    const result = await syncMailbox(input(server, { bookmark }));
    expect(result.messages).toHaveLength(1);
    expect(result.messages[0]).toMatchObject({
      sender: "noreply@slice.bank.in",
      subject: fixture.subject,
      body: fixture.text,
      receivedAt: fixture.date,
    });
  });

  it("closes the session when a command fails mid-sync", async () => {
    const server = new FakeImapServer();
    server.mailboxes = [{ name: "Gone", attrs: ["\\All"] }];
    server.command = jest.fn(server.command.bind(server)).mockImplementation(async (cmd: string) => {
      if (cmd.startsWith("EXAMINE")) return { status: "NO", text: "Mailbox gone", responses: [] };
      return FakeImapServer.prototype.command.call(server, cmd);
    });
    const err = await syncMailbox(input(server)).catch((e) => e);
    expect(err).toBeInstanceOf(ImapError);
    expect(err.message).toBe("EXAMINE failed: Mailbox gone");
    expect(server.closes).toBe(1);
  });
});

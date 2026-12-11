/// <reference types="jest" />
import type { SQLiteDatabase } from "expo-sqlite";
import { migrate } from "@/db/migrations";
import { openNodeDb, type NodeDb } from "@/db/__tests__/nodeSqlite";
import { EMAIL_SENDER_SEEDS } from "@/db/seedEmailSenders";
import {
  connectEmailAccount,
  disconnectEmailAccount,
  getEmailStatus,
  requestBackfill,
} from "@/ingestion/email/account";
import { isSourceEnabled } from "@/ingestion/config";
import { processBatch } from "@/ingestion/queue";
import {
  __setEmailSourceDeps,
  EMAIL_MIN_INTERVAL_MS,
  emailImapSource,
  requestImmediateEmailSync,
} from "@/ingestion/sources/emailImap";
import { FakeImapServer, simpleMail } from "@/ingestion/email/imap/__tests__/fakeServer";
import { loadFixture, loadFixtureBytes } from "@/ingestion/email/__tests__/fixtures";

let mockDb: SQLiteDatabase;
let raw: NodeDb;
let mockSeq = 0;
const mockSecure = new Map<string, string>();
jest.mock("@/db/client", () => ({ getDb: async () => mockDb }));
jest.mock("@/lib/id", () => ({ newId: () => `id${++mockSeq}` }));
jest.mock("expo-secure-store", () => ({
  getItemAsync: async (k: string) => mockSecure.get(k) ?? null,
  setItemAsync: async (k: string, v: string) => {
    mockSecure.set(k, v);
  },
  deleteItemAsync: async (k: string) => {
    mockSecure.delete(k);
  },
}));

const DAY = 24 * 60 * 60 * 1000;
const T0 = new Date("2026-12-10T12:00:00Z").getTime();
let now = T0;
let server: FakeImapServer;

const kv = (key: string) =>
  (raw.prepare("SELECT value FROM app_kv WHERE key = ?").get(key) as { value: string } | undefined)?.value;
const allKv = () => raw.prepare("SELECT key, value FROM app_kv").all() as { key: string; value: string }[];

async function connect(backfillDays = 0) {
  await connectEmailAccount(
    {
      provider: "gmail",
      host: "imap.gmail.com",
      port: 993,
      user: server.user,
      // As Google displays it.
      password: "abcd efgh ijkl mnop",
      backfillDays,
    },
    { transport: server, now }
  );
}

function hdfcMail(n: number, date: number) {
  return server.add(
    simpleMail("HDFC Bank InstaAlerts <alerts@hdfcbank.bank.in>", `Alert ${n}`, `Alert body ${n}`, date),
    date
  );
}

beforeEach(async () => {
  const opened = openNodeDb();
  raw = opened.raw;
  mockDb = opened.db;
  mockSeq = 0;
  mockSecure.clear();
  now = T0;
  await migrate(mockDb);
  raw.exec(`
    INSERT INTO profiles (id, name, is_default, created_at) VALUES ('p1', 'Me', 1, 0);
    INSERT INTO app_kv (key, value) VALUES ('automation:enabled', '1');
  `);
  server = new FakeImapServer();
  __setEmailSourceDeps({ transport: server, available: () => true, now: () => now });
  hdfcMail(0, T0 - 3 * DAY);
});

describe("connectEmailAccount", () => {
  it("keeps the password only in SecureStore, pins the bookmark and seeds email senders", async () => {
    await connect();
    expect(mockSecure.get("email.imap.password")).toBe("abcdefghijklmnop");
    expect(allKv().some((r) => r.value.includes("abcdefghijklmnop"))).toBe(false);
    expect(JSON.parse(kv("email:imap:account")!)).toMatchObject({
      provider: "gmail",
      host: "imap.gmail.com",
      user: "me@example.com",
    });
    expect(JSON.parse(kv("email:imap:bookmark")!)).toEqual({ uidValidity: 7, lastUid: server.uidNext - 1 });
    const senders = raw.prepare("SELECT pattern, label FROM sender_allowlist WHERE channel = 'EMAIL'").all();
    expect(senders).toHaveLength(EMAIL_SENDER_SEEDS.length);
    expect(await isSourceEnabled("email-imap")).toBe(true);
  });

  it("saves nothing when the sign-in fails", async () => {
    server.password = "something-else";
    await expect(connect()).rejects.toMatchObject({ kind: "AUTH" });
    expect(mockSecure.size).toBe(0);
    expect(kv("email:imap:account")).toBeUndefined();
    expect(await isSourceEnabled("email-imap")).toBe(false);
  });

  it("is disabled while the master automation switch is off", async () => {
    await connect();
    raw.exec("UPDATE app_kv SET value = '0' WHERE key = 'automation:enabled'");
    expect(await isSourceEnabled("email-imap")).toBe(false);
  });
});

describe("emailImapSource", () => {
  it("fetches new alerts and saves the bookmark only on commit", async () => {
    await connect();
    const before = kv("email:imap:bookmark");
    hdfcMail(1, T0 + 60_000);
    now = T0 + 2 * 60_000;

    const msgs = await emailImapSource.fetch!();
    expect(msgs.map((m) => m.subject)).toEqual(["Alert 1"]);
    expect(kv("email:imap:bookmark")).toBe(before);

    await emailImapSource.commit!();
    expect(JSON.parse(kv("email:imap:bookmark")!).lastUid).toBe(server.uidNext - 1);
    expect(Number(kv("email:imap:lastSyncAt"))).toBe(now);
  });

  it("parses fetched alerts with the seeded email rules into review cards", async () => {
    await connect();
    const fixture = loadFixture("H5-hdfc-upi-debit.eml");
    server.add(loadFixtureBytes(fixture.file), T0 + 60_000);
    now = T0 + 2 * 60_000;
    const msgs = await emailImapSource.fetch!();
    await processBatch(msgs);
    await emailImapSource.commit!();
    const rows = raw
      .prepare("SELECT channel, sender, subject, status, parsed_json FROM raw_messages")
      .all() as Record<string, unknown>[];
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      channel: "EMAIL",
      sender: "alerts@hdfcbank.bank.in",
      subject: expect.stringContaining("UPI txn"),
      status: "PENDING",
    });
    expect(JSON.parse(rows[0].parsed_json as string)).toMatchObject({
      amount: 250,
      type: "DEBIT",
      merchant: "JOHN DOE",
      accountLast4: "2222",
      ref: "100000000005",
      upiId: null,
    });
    const seeded = raw
      .prepare("SELECT COUNT(*) AS n FROM parsing_rules WHERE channel = 'EMAIL' AND source = 'SEED'")
      .get() as { n: number };
    expect(seeded.n).toBe(17);
  });

  it("throttles foreground syncs to one a minute unless Sync now is pressed", async () => {
    await connect();
    now = T0 + 2 * 60_000;
    await emailImapSource.fetch!();
    await emailImapSource.commit!();
    const connects = server.connects;

    now += EMAIL_MIN_INTERVAL_MS - 1;
    expect(await emailImapSource.fetch!()).toEqual([]);
    expect(server.connects).toBe(connects);

    requestImmediateEmailSync();
    await emailImapSource.fetch!();
    expect(server.connects).toBe(connects + 1);
  });

  it("pauses after a rejected password and stops signing in until reconnected", async () => {
    await connect();
    server.password = "revoked";
    now = T0 + 2 * 60_000;
    await expect(emailImapSource.fetch!()).rejects.toMatchObject({ kind: "AUTH" });
    const status = await getEmailStatus();
    expect(status.authFailed).toBe(true);
    expect(status.lastError?.message).toBe("Invalid credentials (Failure)");
    expect(await isSourceEnabled("email-imap")).toBe(false);

    const connects = server.connects;
    requestImmediateEmailSync();
    expect(await emailImapSource.fetch!()).toEqual([]);
    expect(server.connects).toBe(connects);

    server.password = "abcdefghijklmnop";
    await connect();
    expect((await getEmailStatus()).authFailed).toBe(false);
  });

  it("records network errors without pausing, and keeps the bookmark", async () => {
    await connect();
    const before = kv("email:imap:bookmark");
    server.failConnect = { code: "ERR_IMAP_CONNECT", message: "Could not connect to the mail server" };
    now = T0 + 2 * 60_000;
    await expect(emailImapSource.fetch!()).rejects.toMatchObject({ kind: "CONNECT" });
    const status = await getEmailStatus();
    expect(status.authFailed).toBe(false);
    expect(status.lastError?.message).toBe("Could not connect to the mail server");
    expect(kv("email:imap:bookmark")).toBe(before);
  });

  it("asks to reconnect when the password is missing (backup restored on a new phone)", async () => {
    await connect();
    mockSecure.clear();
    now = T0 + 2 * 60_000;
    expect(await emailImapSource.fetch!()).toEqual([]);
    const status = await getEmailStatus();
    expect(status.hasPassword).toBe(false);
    expect(status.authFailed).toBe(true);
    expect(status.lastError?.message).toMatch(/Reconnect email/);
  });

  it("backfills older mail once when connected with a backfill window", async () => {
    hdfcMail(1, T0 - 40 * DAY);
    await connect(7);
    expect((await getEmailStatus()).backfillPending).toBe(true);
    now = T0 + 2 * 60_000;
    const msgs = await emailImapSource.fetch!();
    expect(msgs.map((m) => m.subject)).toEqual(["Alert 0"]);
    await emailImapSource.commit!();
    expect((await getEmailStatus()).backfillPending).toBe(false);

    await requestBackfill(60, now);
    requestImmediateEmailSync();
    const older = await emailImapSource.fetch!();
    expect(older.map((m) => m.subject).sort()).toEqual(["Alert 0", "Alert 1"]);
  });

  it("disconnect removes the password and every email setting", async () => {
    await connect();
    await disconnectEmailAccount();
    expect(mockSecure.size).toBe(0);
    expect(allKv().filter((r) => r.key.startsWith("email:"))).toEqual([]);
    expect(await isSourceEnabled("email-imap")).toBe(false);
    expect(await emailImapSource.fetch!()).toEqual([]);
  });
});

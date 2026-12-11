/// <reference types="jest" />
import type { SQLiteDatabase } from "expo-sqlite";
import { migrate } from "@/db/migrations";
import { openNodeDb, type NodeDb } from "@/db/__tests__/nodeSqlite";
import { markCommitted } from "@/dao/rawMessages";
import { createTransaction } from "@/dao/transactions";
import { processBatch, reprocessStored } from "@/ingestion/queue";
import type { IncomingMessage } from "@/ingestion/types";
import { allFixtures, loadFixture } from "../email/__tests__/fixtures";
import { ensureEmailRuleSeeds } from "@/db/seedEmailRules";

/**
 * End-to-end pipeline on a real (in-memory) SQLite: prefilter → parse → match
 * → stage, through the actual DAOs. Only the connection and id generation are
 * swapped for test doubles.
 */
let mockDb: SQLiteDatabase;
let raw: NodeDb;
let mockSeq = 0;
jest.mock("@/db/client", () => ({ getDb: async () => mockDb }));
jest.mock("@/lib/id", () => ({ newId: () => `id${++mockSeq}` }));

const MIN = 60 * 1000;
const T0 = new Date("2026-11-14T19:20:00").getTime();

const rows = (sql: string) => raw.prepare(sql).all() as Record<string, unknown>[];
const msg = (id: string) =>
  raw.prepare("SELECT * FROM raw_messages WHERE id = ?").get(id) as Record<string, unknown>;
const parsedOf = (id: string) => JSON.parse(msg(id).parsed_json as string);

// --- Fixture rules (stand-ins for the phase 3 email rules) -------------------
const AMT = String.raw`[\d,]+(?:\.\d+)?`;
const RULES = [
  {
    // HDFC H5 (email UPI debit).
    id: "email-h5",
    channel: "EMAIL",
    sender: "alerts@hdfcbank.bank.in",
    body: String.raw`Rs\.(?<amount>${AMT}) is debited from your account ending (?<last4>\d{4}) towards VPA \S+ \((?<merchant>[^)]+)\) on (?<date>\d{2}-\d{2}-\d{2})\.\s*UPI transaction reference no\.: (?<ref>\d+)`,
    type: "DEBIT",
    dates: ["dd-MM-yy"],
  },
  {
    // A bare-bones HDFC UPI SMS: amount, last4 and ref, but no payee.
    id: "sms-hdfc-upi",
    channel: "SMS",
    sender: "*HDFCBK",
    body: String.raw`Rs\.?(?<amount>${AMT}) debited from A/c (?<last4>\d{4}) UPI Ref (?<ref>\d+)`,
    type: "DEBIT",
    dates: [],
  },
];

function insertRule(r: (typeof RULES)[number]) {
  raw
    .prepare(
      `INSERT INTO parsing_rules (id, label, sender_pattern, body_pattern, flags, type_mode, date_formats, channel, priority, source, enabled, created_at)
       VALUES (?, ?, ?, ?, 'i', ?, ?, ?, 100, 'USER', 1, 0)`
    )
    .run(r.id, r.id, r.sender, r.body, r.type, JSON.stringify(r.dates), r.channel);
}

function setNeedApproval(on: boolean) {
  raw
    .prepare("INSERT OR REPLACE INTO app_kv (key, value) VALUES ('automation:needApproval', ?)")
    .run(on ? "1" : "0");
}

beforeEach(async () => {
  const opened = openNodeDb();
  raw = opened.raw;
  mockDb = opened.db;
  mockSeq = 0;
  await migrate(mockDb);
  raw.exec(`
    INSERT INTO profiles (id, name, is_default, created_at) VALUES ('p1', 'Me', 1, 0);
    INSERT INTO sender_allowlist (id, pattern, label, enabled, channel) VALUES
      ('a1', '*HDFCBK', 'HDFC Bank', 1, 'SMS'),
      ('a2', 'alerts@hdfcbank.bank.in', 'HDFC Bank', 1, 'EMAIL');
  `);
  insertRule(RULES[0]);
  setNeedApproval(true);
});

// --- Messages -----------------------------------------------------------------
const h5 = loadFixture("H5-hdfc-upi-debit.eml");

function email(id: string, over: Partial<IncomingMessage> = {}): IncomingMessage {
  return {
    id,
    source: "email-imap",
    sender: h5.sender,
    subject: h5.subject,
    body: h5.text,
    receivedAt: T0 + 2 * MIN,
    ...over,
  };
}

function sms(id: string, over: Partial<IncomingMessage> = {}): IncomingMessage {
  return {
    id,
    source: "sms-on-open",
    sender: "VM-HDFCBK",
    body: "Rs.250.00 debited from A/c 2222 UPI Ref 100000000005",
    receivedAt: T0,
    ...over,
  };
}

describe("email staging", () => {
  it("stores an email as PENDING with channel and subject", async () => {
    expect(await processBatch([email("e1")])).toBe(1);
    const m = msg("e1");
    expect(m).toMatchObject({ status: "PENDING", channel: "EMAIL", subject: h5.subject });
    expect(parsedOf("e1")).toMatchObject({
      amount: 250,
      type: "DEBIT",
      merchant: "JOHN DOE",
      accountLast4: "2222",
      ref: "100000000005",
      upiId: null,
    });
  });

  it("ignores an allowlisted email that no rule matches (no generic fallback)", async () => {
    const promo = email("e1", { body: "Get Rs. 500 cashback on your next payment!" });
    expect(await processBatch([promo])).toBe(0);
    expect(msg("e1").status).toBe("IGNORED");
  });

  it("ignores the look-alikes and transfers", async () => {
    const files = ["N-hdfc-otp.eml", "N-hdfc-tnc.eml"];
    await processBatch(
      files.map((f, i) => {
        const fx = loadFixture(f);
        return email(`n${i}`, { sender: fx.sender, subject: fx.subject, body: fx.text });
      })
    );
    expect(rows("SELECT status FROM raw_messages")).toEqual([{ status: "IGNORED" }, { status: "IGNORED" }]);
  });

  it("dedups the same email read twice", async () => {
    await processBatch([email("e1")]);
    expect(await processBatch([email("e2")])).toBe(0);
    expect(rows("SELECT id FROM raw_messages")).toEqual([{ id: "e1" }]);
  });
});

describe("SMS ↔ email dedup", () => {
  beforeEach(() => insertRule(RULES[1]));

  it("folds a later SMS into the pending email and fills nothing it already has", async () => {
    await processBatch([email("e1")]);
    expect(await processBatch([sms("s1", { receivedAt: T0 + 3 * MIN })])).toBe(0);
    expect(msg("s1")).toMatchObject({ status: "DUPLICATE", duplicate_of: "e1", transaction_id: null });
    expect(parsedOf("e1").merchant).toBe("JOHN DOE");
  });

  it("folds a later email into the pending SMS and gives the SMS the payee", async () => {
    await processBatch([sms("s1")]);
    expect(parsedOf("s1").merchant).toBeNull();
    await processBatch([email("e1")]);
    expect(msg("e1")).toMatchObject({ status: "DUPLICATE", duplicate_of: "s1" });
    expect(parsedOf("s1").merchant).toBe("JOHN DOE");
    expect(msg("s1").status).toBe("PENDING");
  });

  it("auto-commits the SMS once the email completes it (approval off)", async () => {
    setNeedApproval(false);
    await processBatch([sms("s1")]); // no payee → not auto-committable
    expect(msg("s1").status).toBe("PENDING");
    await processBatch([email("e1")]);
    const tx = rows("SELECT id, amount, ref, note, account_last4, raw_message_id FROM transactions");
    expect(tx).toEqual([
      expect.objectContaining({ amount: 250, ref: "100000000005", raw_message_id: "s1", account_last4: "2222" }),
    ]);
    expect(msg("s1").status).toBe("COMMITTED");
    // The email that completed it is linked to the same transaction.
    expect(msg("e1")).toMatchObject({ status: "DUPLICATE", transaction_id: tx[0].id });
  });

  it("marks an email for an already-committed payment DUPLICATE and fills the transaction's gaps", async () => {
    setNeedApproval(false);
    // An SMS rule with a payee but no ref/last4, so it auto-commits bare.
    raw.exec("DELETE FROM parsing_rules WHERE id = 'sms-hdfc-upi'");
    insertRule({
      ...RULES[1],
      id: "sms-hdfc-bare",
      body: String.raw`Rs\.?(?<amount>${AMT}) paid to (?<merchant>[A-Z ]+?)\.`,
    });
    await processBatch([sms("s1", { body: "Rs.250.00 paid to JOHN DOE." })]);
    const [tx] = rows("SELECT id, ref, account_last4, account_id FROM transactions");
    expect(tx).toMatchObject({ ref: null, account_last4: null, account_id: null });

    await processBatch([email("e1")]);
    expect(msg("e1")).toMatchObject({ status: "DUPLICATE", transaction_id: tx.id });
    const [after] = rows("SELECT ref, account_last4, account_id FROM transactions");
    expect(after.ref).toBe("100000000005");
    expect(after.account_last4).toBe("2222");
    expect(after.account_id).not.toBeNull();
    // Both channels resolve to one "HDFC Bank ••2222" account.
    expect(rows("SELECT bank, last4 FROM accounts")).toEqual([{ bank: "HDFC Bank", last4: "2222" }]);
  });

  it("keeps two identical email-only payments 10 minutes apart", async () => {
    const second = email("e2", {
      receivedAt: T0 + 12 * MIN,
      body: h5.text.replace("100000000005", "100000000006"),
    });
    const noRef = (m: IncomingMessage) => ({ ...m, body: m.body.replace(/UPI transaction reference no\.: \d+\./, "") });
    // Without refs, only the one-message-per-sender rule keeps them apart.
    raw.exec("UPDATE parsing_rules SET body_pattern = REPLACE(body_pattern, '\\.\\s*UPI transaction reference no\\.: (?<ref>\\d+)', '') WHERE id = 'email-h5'");
    expect(await processBatch([noRef(email("e1")), noRef(second)])).toBe(2);
    expect(rows("SELECT status FROM raw_messages ORDER BY id")).toEqual([
      { status: "PENDING" },
      { status: "PENDING" },
    ]);
  });

  it("leaves an ambiguous match PENDING and never auto-commits it", async () => {
    setNeedApproval(true);
    // Two pending SMS for ₹250 from different senders, no refs, same account.
    raw.exec("DELETE FROM parsing_rules WHERE id = 'sms-hdfc-upi'");
    insertRule({ ...RULES[1], id: "sms-any", sender: "*", body: String.raw`Rs\.?(?<amount>${AMT}) debited from A/c (?<last4>\d{4})` });
    raw.exec("INSERT INTO sender_allowlist (id, pattern, label, enabled, channel) VALUES ('a3', '*PAYTM*', 'Paytm', 1, 'SMS')");
    await processBatch([
      sms("s1", { body: "Rs.250.00 debited from A/c 2222" }),
      sms("s2", { sender: "AD-PAYTMB", body: "Rs.250.00 debited from A/c 2222", receivedAt: T0 + 2 * MIN }),
    ]);
    setNeedApproval(false);
    const noRef = email("e1", { body: h5.text.replace(/UPI transaction reference no\.: \d+\./, "") });
    raw.exec("UPDATE parsing_rules SET body_pattern = REPLACE(body_pattern, '\\.\\s*UPI transaction reference no\\.: (?<ref>\\d+)', '') WHERE id = 'email-h5'");
    await processBatch([noRef]);
    expect(msg("e1").status).toBe("PENDING");
    expect(rows("SELECT COUNT(*) AS n FROM transactions")).toEqual([{ n: 0 }]);
  });
});

describe("committing a primary", () => {
  it("links the primary's duplicates to the new transaction", async () => {
    insertRule(RULES[1]);
    await processBatch([sms("s1")]);
    await processBatch([email("e1")]);
    const txId = await createTransaction(
      { profileId: "p1", categoryId: null, amount: 250, type: "DEBIT", timestamp: T0, note: null, tagNames: [] },
      { source: "AUTO", rawMessageId: "s1", ref: "100000000005" }
    );
    await markCommitted("s1", txId);
    expect(msg("e1")).toMatchObject({ status: "DUPLICATE", transaction_id: txId });
  });
});

describe("re-processing", () => {
  it("doesn't resurrect a payment the email already recorded once an SMS rule is added", async () => {
    setNeedApproval(false);
    await processBatch([sms("s1")]); // no SMS rule yet → generic fallback, no name → PENDING
    await processBatch([email("e1", { receivedAt: T0 + 40 * MIN })]); // outside the window → its own tx
    raw.exec("UPDATE raw_messages SET status = 'IGNORED' WHERE id = 's1'"); // the user dismissed the SMS card
    expect(rows("SELECT COUNT(*) AS n FROM transactions")).toEqual([{ n: 1 }]);

    insertRule(RULES[1]);
    const pending = await reprocessStored();
    expect(pending).toBe(0);
    expect(msg("s1")).toMatchObject({ status: "DUPLICATE" });
  });
});

describe("with the seeded email rules (phase 3)", () => {
  beforeEach(async () => {
    raw.exec("DELETE FROM parsing_rules WHERE id = 'email-h5'");
    raw.exec(`INSERT INTO sender_allowlist (id, pattern, label, enabled, channel) VALUES
      ('a3', 'noreply@slice.bank.in', 'slice', 1, 'EMAIL'),
      ('a4', '*SLCBNK', 'slice', 1, 'SMS')`);
    await ensureEmailRuleSeeds();
    insertRule(RULES[1]);
  });

  it("stages every catalog transaction fixture and ignores the rest", async () => {
    raw.exec(`INSERT INTO sender_allowlist (id, pattern, label, enabled, channel) VALUES
      ('b1', 'no-reply@bankofbaroda.bank.in', 'Bank of Baroda', 1, 'EMAIL'),
      ('b2', 'credit_cards@icici.bank.in', 'ICICI Bank', 1, 'EMAIL'),
      ('b3', 'credit_cards@icicibank.com', 'ICICI Bank', 1, 'EMAIL'),
      ('b4', 'alerts@yes.bank.in', 'YES Bank (RCS)', 1, 'EMAIL')`);
    const all = allFixtures();
    await processBatch(
      all.map((f, i) => ({
        id: `f${i}`,
        source: "email-imap" as const,
        sender: f.sender,
        subject: f.subject,
        body: f.text,
        receivedAt: f.date,
      }))
    );
    const statusOf = (file: string) => msg(`f${all.findIndex((f) => f.file === file)}`).status;
    const rejected = all.filter((f) => f.template.startsWith("NEG-") || ["S5", "S6", "I3"].includes(f.template));
    for (const f of all) {
      expect([f.file, statusOf(f.file)]).toEqual([f.file, rejected.includes(f) ? "IGNORED" : "PENDING"]);
    }
  });

  it("merges a slice UPI SMS with its email by RRN", async () => {
    insertRule({
      id: "sms-slice",
      channel: "SMS",
      sender: "*SLCBNK",
      body: String.raw`Rs\.?\s*(?<amount>${AMT}) debited from A/c XX(?<last4>\d{4}).*?UPI Ref:? (?<ref>\d+)`,
      type: "DEBIT",
      dates: [],
    });
    const s2 = loadFixture("S2-slice-upi-debit.eml");
    await processBatch([
      {
        id: "s1",
        source: "sms-on-open",
        sender: "JD-SLCBNK-S",
        body: "Rs.120.00 debited from A/c XX4444 to JOHN DOE. UPI Ref: 400000000001 -slice",
        receivedAt: s2.date - 30_000,
      },
    ]);
    await processBatch([email("e1", { sender: s2.sender, subject: s2.subject, body: s2.text, receivedAt: s2.date })]);
    expect(msg("e1")).toMatchObject({ status: "DUPLICATE", duplicate_of: "s1" });
    expect(parsedOf("s1")).toMatchObject({ amount: 120, ref: "400000000001", accountLast4: "4444" });
  });
});

describe("transfers between your own accounts", () => {
  const setOwnName = (name: string) =>
    raw.prepare("INSERT OR REPLACE INTO app_kv (key, value) VALUES ('profile:ownName', ?)").run(name);

  beforeEach(() => setNeedApproval(false));

  it("keeps a message naming you in review even with approval off", async () => {
    setOwnName("John Doe"); // the H5 fixture's payee
    expect(await processBatch([email("e1")])).toBe(1);
    expect(msg("e1").status).toBe("PENDING");
    expect(rows("SELECT id FROM transactions")).toEqual([]);
  });

  it("still auto-adds payments to anyone else", async () => {
    setOwnName("Jane Doe");
    expect(await processBatch([email("e1")])).toBe(0);
    expect(msg("e1").status).toBe("COMMITTED");
    expect(rows("SELECT amount FROM transactions")).toEqual([{ amount: 250 }]);
  });
});

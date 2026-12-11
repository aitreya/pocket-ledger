/// <reference types="jest" />
import { LATEST_VERSION, migrate } from "@/db/migrations";
import {
  SCHEMA_V1,
  SCHEMA_V2,
  SCHEMA_V3,
  SCHEMA_V4,
  SCHEMA_V5,
  SCHEMA_V6,
  SCHEMA_V7,
} from "@/db/schema.sql";
import { openNodeDb as open, type NodeDb } from "./nodeSqlite";

const all = (raw: NodeDb, sql: string) =>
  raw.prepare(sql).all() as Record<string, unknown>[];

/** A v7 database holding one SMS that was committed as a transaction. */
function seedV7(raw: NodeDb): void {
  for (const sql of [SCHEMA_V1, SCHEMA_V2, SCHEMA_V3, SCHEMA_V4, SCHEMA_V5, SCHEMA_V6, SCHEMA_V7]) {
    raw.exec(sql);
  }
  raw.exec("PRAGMA user_version = 7");
  raw.exec(`
    INSERT INTO profiles (id, name, is_default, created_at) VALUES ('p1', 'Me', 1, 0);
    INSERT INTO raw_messages (id, source, sender, body, received_at, hash, status, parsed_json, transaction_id, created_at)
      VALUES ('m1', 'sms-on-open', 'VM-HDFCBK', 'Rs.100 debited', 1000, 'h1', 'PENDING', '{"amount":100}', NULL, 1000),
             ('m2', 'sms-on-open', 'VM-HDFCBK', 'Rs.200 debited', 2000, 'h2', 'IGNORED', NULL, NULL, 2000);
    INSERT INTO transactions (id, profile_id, amount, type, timestamp, created_at, updated_at, source, raw_message_id)
      VALUES ('t1', 'p1', 100, 'DEBIT', 1000, 1000, 1000, 'AUTO', 'm1');
    UPDATE raw_messages SET status = 'COMMITTED', transaction_id = 't1' WHERE id = 'm1';
    INSERT INTO sender_allowlist (id, pattern, label, enabled) VALUES ('a1', '*HDFCBK', 'HDFC Bank', 1);
    INSERT INTO parsing_rules (id, label, body_pattern, created_at) VALUES ('r1', 'Rule', 'x', 0);
  `);
}

describe("migrate", () => {
  it("builds a fresh database up to the latest version", async () => {
    const { raw, db } = open();
    await migrate(db);
    const v = raw.prepare("PRAGMA user_version").get() as { user_version: number };
    expect(v.user_version).toBe(LATEST_VERSION);
    expect(LATEST_VERSION).toBe(8);
    const cols = all(raw, "PRAGMA table_info(raw_messages)").map((c) => c.name);
    expect(cols).toEqual(expect.arrayContaining(["channel", "subject", "duplicate_of"]));
  });

  it("v7 → v8 keeps rows and the transaction ↔ message links", async () => {
    const { raw, db } = open();
    seedV7(raw);
    await migrate(db);

    const msgs = all(raw, "SELECT id, channel, status, transaction_id, duplicate_of FROM raw_messages ORDER BY id");
    expect(msgs).toEqual([
      { id: "m1", channel: "SMS", status: "COMMITTED", transaction_id: "t1", duplicate_of: null },
      { id: "m2", channel: "SMS", status: "IGNORED", transaction_id: null, duplicate_of: null },
    ]);
    // The drop of the old table must not have nulled the transaction's link.
    expect(all(raw, "SELECT raw_message_id, ref FROM transactions")).toEqual([
      { raw_message_id: "m1", ref: null },
    ]);
    expect(all(raw, "SELECT channel FROM sender_allowlist")).toEqual([{ channel: "SMS" }]);
    expect(all(raw, "SELECT channel FROM parsing_rules")).toEqual([{ channel: "SMS" }]);
    expect(all(raw, "PRAGMA foreign_key_check")).toEqual([]);
    expect((raw.prepare("PRAGMA foreign_keys").get() as { foreign_keys: number }).foreign_keys).toBe(1);
  });

  it("v8 accepts DUPLICATE rows and still enforces the links", async () => {
    const { raw, db } = open();
    seedV7(raw);
    await migrate(db);

    raw.exec(`INSERT INTO raw_messages (id, source, channel, sender, subject, body, received_at, hash, status, transaction_id, duplicate_of, created_at)
      VALUES ('m3', 'email-imap', 'EMAIL', 'alerts@hdfcbank.bank.in', 'A payment', 'Rs. 100 debited', 1100, 'h3', 'DUPLICATE', 't1', NULL, 1100)`);
    expect(() =>
      raw.exec(`INSERT INTO raw_messages (id, source, sender, body, received_at, hash, status, created_at)
        VALUES ('m4', 'sms-on-open', 'X', 'y', 1, 'h4', 'BOGUS', 1)`)
    ).toThrow();

    // Deleting the transaction still clears every link to it (FK action intact).
    raw.exec("DELETE FROM transactions WHERE id = 't1'");
    expect(all(raw, "SELECT id, transaction_id FROM raw_messages WHERE id IN ('m1','m3') ORDER BY id")).toEqual([
      { id: "m1", transaction_id: null },
      { id: "m3", transaction_id: null },
    ]);
  });

  it("is a no-op when run again", async () => {
    const { raw, db } = open();
    seedV7(raw);
    await migrate(db);
    await migrate(db);
    expect(all(raw, "SELECT COUNT(*) AS n FROM raw_messages")).toEqual([{ n: 2 }]);
  });
});

/**
 * Phase 1 schema (v1).
 *
 * `amount` is always a positive magnitude; the sign is derived from `type`.
 * `category_id` is nullable (ON DELETE SET NULL → "Uncategorized").
 * `profile_id` uses ON DELETE RESTRICT so a profile with transactions can't be
 * deleted out from under its rows.
 *
 * Foreign keys only take effect when `PRAGMA foreign_keys = ON` is set on the
 * connection (see client.ts) — SQLite ignores them otherwise.
 */
export const SCHEMA_V1 = `
CREATE TABLE IF NOT EXISTS profiles (
  id          TEXT    PRIMARY KEY NOT NULL,
  name        TEXT    NOT NULL UNIQUE,
  is_default  INTEGER NOT NULL DEFAULT 0,
  created_at  INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS categories (
  id          TEXT    PRIMARY KEY NOT NULL,
  name        TEXT    NOT NULL UNIQUE,
  color       TEXT,
  icon        TEXT,
  created_at  INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS tags (
  id          TEXT    PRIMARY KEY NOT NULL,
  name        TEXT    NOT NULL COLLATE NOCASE UNIQUE,
  created_at  INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS transactions (
  id          TEXT    PRIMARY KEY NOT NULL,
  profile_id  TEXT    NOT NULL REFERENCES profiles(id) ON DELETE RESTRICT,
  category_id TEXT    REFERENCES categories(id) ON DELETE SET NULL,
  amount      REAL    NOT NULL CHECK (amount > 0),
  type        TEXT    NOT NULL CHECK (type IN ('DEBIT','CREDIT')),
  timestamp   INTEGER NOT NULL,
  note        TEXT,
  created_at  INTEGER NOT NULL,
  updated_at  INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS transaction_tags (
  transaction_id TEXT NOT NULL REFERENCES transactions(id) ON DELETE CASCADE,
  tag_id         TEXT NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
  PRIMARY KEY (transaction_id, tag_id)
);

CREATE INDEX IF NOT EXISTS idx_tx_timestamp ON transactions(timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_tx_profile   ON transactions(profile_id);
CREATE INDEX IF NOT EXISTS idx_tx_category  ON transactions(category_id);
CREATE INDEX IF NOT EXISTS idx_txtags_tag   ON transaction_tags(tag_id);
CREATE INDEX IF NOT EXISTS idx_txtags_tx    ON transaction_tags(transaction_id);
`;

/**
 * Phase 2 (v2) additions — automated SMS ingestion. Additive only: new tables
 * plus nullable/defaulted columns on `transactions`, so all v1 rows keep working.
 * Order matters: raw_messages is created before the transactions FK that points
 * to it.
 */
export const SCHEMA_V2 = `
CREATE TABLE IF NOT EXISTS raw_messages (
  id             TEXT PRIMARY KEY NOT NULL,
  source         TEXT NOT NULL,
  sender         TEXT NOT NULL,
  body           TEXT NOT NULL,
  received_at    INTEGER NOT NULL,
  hash           TEXT NOT NULL UNIQUE,
  status         TEXT NOT NULL CHECK (status IN ('NEW','IGNORED','PENDING','COMMITTED','FAILED')),
  parsed_json    TEXT,
  confidence     REAL,
  matched_rule   TEXT,
  transaction_id TEXT REFERENCES transactions(id) ON DELETE SET NULL,
  created_at     INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS merchant_routes (
  id          TEXT PRIMARY KEY NOT NULL,
  match_type  TEXT NOT NULL CHECK (match_type IN ('EXACT','CONTAINS','REGEX')),
  pattern     TEXT NOT NULL COLLATE NOCASE,
  category_id TEXT REFERENCES categories(id) ON DELETE SET NULL,
  tag_ids     TEXT,
  priority    INTEGER NOT NULL DEFAULT 0,
  source      TEXT NOT NULL CHECK (source IN ('SEED','LEARNED')) DEFAULT 'SEED',
  hit_count   INTEGER NOT NULL DEFAULT 0,
  enabled     INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS sender_allowlist (
  id       TEXT PRIMARY KEY NOT NULL,
  pattern  TEXT NOT NULL UNIQUE COLLATE NOCASE,
  label    TEXT,
  enabled  INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS app_kv (
  key   TEXT PRIMARY KEY NOT NULL,
  value TEXT
);

ALTER TABLE transactions ADD COLUMN source TEXT NOT NULL DEFAULT 'MANUAL';
ALTER TABLE transactions ADD COLUMN raw_message_id TEXT REFERENCES raw_messages(id) ON DELETE SET NULL;
ALTER TABLE transactions ADD COLUMN confidence REAL;
ALTER TABLE transactions ADD COLUMN account_last4 TEXT;

CREATE INDEX IF NOT EXISTS idx_raw_status     ON raw_messages(status);
CREATE INDEX IF NOT EXISTS idx_raw_received   ON raw_messages(received_at DESC);
CREATE INDEX IF NOT EXISTS idx_routes_enabled ON merchant_routes(enabled, priority DESC);
`;

/**
 * v3 — per-transaction "exclude from totals" flag. Additive: a single defaulted
 * column, so every existing row keeps counting (excluded = 0). Excluded rows
 * still live in the ledger; the stats queries filter them out.
 */
export const SCHEMA_V3 = `
ALTER TABLE transactions ADD COLUMN excluded INTEGER NOT NULL DEFAULT 0;
`;

/**
 * v4 — user-extensible declarative parsing rules. The hard-coded bank regexes
 * move here as SEED rows (see seedParsingRules), and users can add their own for
 * any bank/format. `body_pattern` is a regex source with named groups;
 * `date_formats` is a JSON array of date-fns format strings.
 */
export const SCHEMA_V5 = `
CREATE TABLE IF NOT EXISTS accounts (
  id         TEXT PRIMARY KEY NOT NULL,
  bank       TEXT NOT NULL,
  bank_key   TEXT NOT NULL,
  last4      TEXT NOT NULL,
  type       TEXT CHECK (type IN ('SAVINGS','CURRENT','CREDIT_CARD','WALLET','OTHER')),
  label      TEXT,
  created_at INTEGER NOT NULL,
  UNIQUE (bank_key, last4)
);

ALTER TABLE transactions ADD COLUMN account_id TEXT REFERENCES accounts(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_tx_account ON transactions(account_id);
`;

/**
 * v6 — Phase 3 smart routing. Adds UPI-aware columns to merchant_routes so a
 * route can key off an exact VPA, carry a display label + class, and track
 * provenance/recency. Additive: all new columns are nullable, so existing v2
 * routes (merchant CONTAINS rules) keep matching unchanged. The partial unique
 * index makes upi_id the primary key for UPI routes without constraining the
 * many card routes whose upi_id stays NULL.
 */
export const SCHEMA_V6 = `
ALTER TABLE merchant_routes ADD COLUMN upi_id       TEXT;
ALTER TABLE merchant_routes ADD COLUMN display_name TEXT;
ALTER TABLE merchant_routes ADD COLUMN upi_class    TEXT;
ALTER TABLE merchant_routes ADD COLUMN note         TEXT;
ALTER TABLE merchant_routes ADD COLUMN last_seen    INTEGER;
ALTER TABLE merchant_routes ADD COLUMN created_from TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_routes_upi ON merchant_routes(upi_id) WHERE upi_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_routes_pattern ON merchant_routes(pattern, match_type);
`;

/**
 * v7 — splitting a transaction with other people.
 *
 * `transactions.my_share` is the crux: NULL means "not split, the whole amount is
 * mine" (every pre-v7 row), and a number means "only this much was mine". Every
 * spending query therefore reads COALESCE(my_share, amount) instead of `amount`,
 * while the ledger keeps showing `amount` — what actually left the account.
 *
 * The invariant `my_share + SUM(transaction_splits.amount) = amount` is enforced
 * in the DAO (saveSplit writes both sides in one transaction), not by SQLite.
 *
 * `settled_amount` accumulates rather than being a boolean so partial paybacks
 * work; a line is settled when settled_amount >= amount, and `settled_at` stamps
 * the moment it got there.
 *
 * `reimbursement` marks a CREDIT that's someone paying me back, not income —
 * without it, settling a split would inflate income by money that was never mine.
 */
export const SCHEMA_V7 = `
CREATE TABLE IF NOT EXISTS people (
  id         TEXT PRIMARY KEY NOT NULL,
  name       TEXT NOT NULL COLLATE NOCASE UNIQUE,
  phone      TEXT,
  note       TEXT,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS transaction_splits (
  id             TEXT    PRIMARY KEY NOT NULL,
  transaction_id TEXT    NOT NULL REFERENCES transactions(id) ON DELETE CASCADE,
  person_id      TEXT    NOT NULL REFERENCES people(id) ON DELETE CASCADE,
  amount         REAL    NOT NULL CHECK (amount > 0),
  settled_amount REAL    NOT NULL DEFAULT 0,
  settled_at     INTEGER,
  created_at     INTEGER NOT NULL,
  UNIQUE (transaction_id, person_id)
);

ALTER TABLE transactions ADD COLUMN my_share REAL;
ALTER TABLE transactions ADD COLUMN reimbursement INTEGER NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_splits_tx      ON transaction_splits(transaction_id);
CREATE INDEX IF NOT EXISTS idx_splits_person  ON transaction_splits(person_id);
CREATE INDEX IF NOT EXISTS idx_splits_open    ON transaction_splits(person_id, settled_at);
`;

export const SCHEMA_V4 = `
CREATE TABLE IF NOT EXISTS parsing_rules (
  id             TEXT PRIMARY KEY NOT NULL,
  label          TEXT NOT NULL,
  sender_pattern TEXT,
  body_pattern   TEXT NOT NULL,
  flags          TEXT NOT NULL DEFAULT 'i',
  type_mode      TEXT NOT NULL CHECK (type_mode IN ('DEBIT','CREDIT','AUTO')) DEFAULT 'AUTO',
  merchant_const TEXT,
  date_formats   TEXT,
  priority       INTEGER NOT NULL DEFAULT 0,
  source         TEXT NOT NULL CHECK (source IN ('SEED','USER')) DEFAULT 'USER',
  enabled        INTEGER NOT NULL DEFAULT 1,
  hit_count      INTEGER NOT NULL DEFAULT 0,
  created_at     INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_parsing_enabled ON parsing_rules(enabled, priority DESC);
`;

/**
 * v8 — multi-channel ingestion (email alongside SMS).
 *
 * `raw_messages` is rebuilt rather than altered: it gains `channel`, `subject`
 * and `duplicate_of`, and its status CHECK gains 'DUPLICATE', which SQLite can
 * only do by recreating the table. The migration runs this with foreign keys
 * OFF, so dropping the old table doesn't fire `transactions.raw_message_id ON
 * DELETE SET NULL` and every transaction keeps its link (the rename makes the
 * reference resolve again). Channel is backfilled from the source id.
 */
export const SCHEMA_V8_RAW_MESSAGES = `
CREATE TABLE raw_messages_v8 (
  id             TEXT PRIMARY KEY NOT NULL,
  source         TEXT NOT NULL,
  channel        TEXT NOT NULL DEFAULT 'SMS' CHECK (channel IN ('SMS','EMAIL','NOTIFICATION')),
  sender         TEXT NOT NULL,
  subject        TEXT,
  body           TEXT NOT NULL,
  received_at    INTEGER NOT NULL,
  hash           TEXT NOT NULL UNIQUE,
  status         TEXT NOT NULL CHECK (status IN ('NEW','IGNORED','PENDING','COMMITTED','FAILED','DUPLICATE')),
  parsed_json    TEXT,
  confidence     REAL,
  matched_rule   TEXT,
  transaction_id TEXT REFERENCES transactions(id) ON DELETE SET NULL,
  duplicate_of   TEXT REFERENCES raw_messages(id) ON DELETE SET NULL,
  created_at     INTEGER NOT NULL
);

INSERT INTO raw_messages_v8
  (id, source, channel, sender, subject, body, received_at, hash, status,
   parsed_json, confidence, matched_rule, transaction_id, duplicate_of, created_at)
SELECT id, source,
       CASE source WHEN 'email-imap' THEN 'EMAIL'
                   WHEN 'android-notification' THEN 'NOTIFICATION'
                   ELSE 'SMS' END,
       sender, NULL, body, received_at, hash, status,
       parsed_json, confidence, matched_rule, transaction_id, NULL, created_at
  FROM raw_messages;

DROP TABLE raw_messages;
ALTER TABLE raw_messages_v8 RENAME TO raw_messages;

CREATE INDEX IF NOT EXISTS idx_raw_status   ON raw_messages(status);
CREATE INDEX IF NOT EXISTS idx_raw_received ON raw_messages(received_at DESC);
CREATE INDEX IF NOT EXISTS idx_raw_dup      ON raw_messages(duplicate_of);
CREATE INDEX IF NOT EXISTS idx_raw_tx       ON raw_messages(transaction_id);
`;

/** v8 — channel on allowlist entries and parsing rules (existing rows are SMS). */
export const SCHEMA_V8_ALLOWLIST_CHANNEL = `
ALTER TABLE sender_allowlist ADD COLUMN channel TEXT NOT NULL DEFAULT 'SMS';
`;
export const SCHEMA_V8_RULES_CHANNEL = `
ALTER TABLE parsing_rules ADD COLUMN channel TEXT NOT NULL DEFAULT 'SMS';
`;

/** v8 — the payment reference (UPI RRN, UTR, …), so a later message can match it. */
export const SCHEMA_V8_TX_REF = `
ALTER TABLE transactions ADD COLUMN ref TEXT;
CREATE INDEX IF NOT EXISTS idx_tx_ref ON transactions(ref) WHERE ref IS NOT NULL;
`;

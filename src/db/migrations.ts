import type { SQLiteDatabase } from "expo-sqlite";
import {
  SCHEMA_V1,
  SCHEMA_V2,
  SCHEMA_V3,
  SCHEMA_V4,
  SCHEMA_V5,
  SCHEMA_V6,
  SCHEMA_V7,
  SCHEMA_V8_ALLOWLIST_CHANNEL,
  SCHEMA_V8_RAW_MESSAGES,
  SCHEMA_V8_RULES_CHANNEL,
  SCHEMA_V8_TX_REF,
} from "./schema.sql";

/**
 * Ordered migration steps. `version` is the schema version this step *produces*.
 * The runner applies every step whose version is greater than the DB's current
 * `user_version`, in order, then stamps the new version.
 *
 * Add new steps by appending — never edit a shipped step.
 */
type Migration = {
  version: number;
  up: (db: SQLiteDatabase) => Promise<void>;
  /**
   * Run with foreign keys switched off. Needed by steps that rebuild a table
   * other tables reference: with keys on, dropping the old table would fire
   * their ON DELETE actions. Keys can't be toggled inside a transaction, so the
   * runner does it around the step and checks integrity afterwards.
   */
  foreignKeysOff?: boolean;
};

const MIGRATIONS: Migration[] = [
  {
    version: 1,
    up: async (db) => {
      await db.execAsync(SCHEMA_V1);
    },
  },
  {
    // Phase 2: ingestion tables + transactions source columns. Seeding of
    // routes/allowlist happens post-migrate in client.ts (needs categories).
    version: 2,
    up: async (db) => {
      await db.execAsync(SCHEMA_V2);
    },
  },
  {
    // v3: per-transaction "exclude from totals" flag. Idempotent — only adds the
    // column if a half-applied earlier run didn't already, so a re-run can't throw
    // "duplicate column name" and wedge startup.
    version: 3,
    up: async (db) => {
      if (!(await columnExists(db, "transactions", "excluded"))) {
        await db.execAsync(SCHEMA_V3);
      }
    },
  },
  {
    // v4: user-extensible declarative parsing rules (seeded post-migrate).
    version: 4,
    up: async (db) => {
      await db.execAsync(SCHEMA_V4);
    },
  },
  {
    // v5: lightweight accounts (bank + last4) + transactions.account_id.
    version: 5,
    up: async (db) => {
      if (!(await columnExists(db, "transactions", "account_id"))) {
        await db.execAsync(SCHEMA_V5);
      }
    },
  },
  {
    // v6: Phase 3 UPI-aware columns on merchant_routes. Guarded on upi_id so a
    // re-run can't throw "duplicate column name" (all six adds are atomic per the
    // wrapping transaction, so one guard covers the whole block).
    version: 6,
    up: async (db) => {
      if (!(await columnExists(db, "merchant_routes", "upi_id"))) {
        await db.execAsync(SCHEMA_V6);
      }
    },
  },
  {
    // v7: splitting transactions with people. Guarded on my_share so a re-run
    // can't throw "duplicate column name" (both adds are atomic per the wrapping
    // transaction, so one guard covers the block).
    version: 7,
    up: async (db) => {
      if (!(await columnExists(db, "transactions", "my_share"))) {
        await db.execAsync(SCHEMA_V7);
      }
    },
  },
  {
    // v8: email alongside SMS. Rebuilds raw_messages (channel, subject,
    // duplicate_of, DUPLICATE status) and adds channel to the allowlist and
    // rules plus transactions.ref. Each part is guarded on its own column.
    version: 8,
    foreignKeysOff: true,
    up: async (db) => {
      if (!(await columnExists(db, "raw_messages", "channel"))) {
        await db.execAsync(SCHEMA_V8_RAW_MESSAGES);
      }
      if (!(await columnExists(db, "sender_allowlist", "channel"))) {
        await db.execAsync(SCHEMA_V8_ALLOWLIST_CHANNEL);
      }
      if (!(await columnExists(db, "parsing_rules", "channel"))) {
        await db.execAsync(SCHEMA_V8_RULES_CHANNEL);
      }
      if (!(await columnExists(db, "transactions", "ref"))) {
        await db.execAsync(SCHEMA_V8_TX_REF);
      }
    },
  },
];

/** True if `table` already has a column named `column`. */
async function columnExists(
  db: SQLiteDatabase,
  table: string,
  column: string
): Promise<boolean> {
  const cols = await db.getAllAsync<{ name: string }>(
    `PRAGMA table_info(${table})`
  );
  return cols.some((c) => c.name === column);
}

export const LATEST_VERSION = MIGRATIONS[MIGRATIONS.length - 1].version;

export async function migrate(db: SQLiteDatabase): Promise<void> {
  const row = await db.getFirstAsync<{ user_version: number }>(
    "PRAGMA user_version"
  );
  const current = row?.user_version ?? 0;

  for (const m of MIGRATIONS) {
    if (m.version > current) {
      if (m.foreignKeysOff) await db.execAsync("PRAGMA foreign_keys = OFF;");
      try {
        await db.withTransactionAsync(async () => {
          await m.up(db);
        });
      } finally {
        if (m.foreignKeysOff) await db.execAsync("PRAGMA foreign_keys = ON;");
      }
      if (m.foreignKeysOff) await warnOnForeignKeyViolations(db, m.version);
      // PRAGMA user_version doesn't accept bound params; version is an integer
      // we control, so interpolation here is safe.
      await db.execAsync(`PRAGMA user_version = ${m.version}`);
    }
  }
}

/**
 * Integrity check after a keys-off step. Violations are logged, not thrown:
 * failing here would wedge app startup over rows the user can still fix.
 */
async function warnOnForeignKeyViolations(
  db: SQLiteDatabase,
  version: number
): Promise<void> {
  const rows = await db.getAllAsync<{ table: string }>("PRAGMA foreign_key_check");
  if (rows.length) {
    console.warn(
      `[migrate] v${version}: ${rows.length} foreign-key violation(s) in`,
      [...new Set(rows.map((r) => r.table))].join(", ")
    );
  }
}

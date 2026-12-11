import type { SQLiteDatabase } from "expo-sqlite";

/**
 * Node's built-in SQLite behind the handful of expo-sqlite methods the app's
 * migrations and DAOs use, so tests can run real SQL in memory. Test-only.
 */
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { DatabaseSync } = require("node:sqlite") as {
  DatabaseSync: new (path: string) => NodeDb;
};

export interface NodeDb {
  exec(sql: string): void;
  prepare(sql: string): {
    all(...params: unknown[]): unknown[];
    get(...params: unknown[]): unknown;
    run(...params: unknown[]): unknown;
  };
}

export function adapt(raw: NodeDb): SQLiteDatabase {
  const db = {
    execAsync: async (sql: string) => raw.exec(sql),
    getAllAsync: async (sql: string, params: unknown[] = []) =>
      raw.prepare(sql).all(...params),
    getFirstAsync: async (sql: string, params: unknown[] = []) =>
      raw.prepare(sql).get(...params) ?? null,
    runAsync: async (sql: string, params: unknown[] = []) =>
      raw.prepare(sql).run(...params),
    withTransactionAsync: async (fn: () => Promise<void>) => {
      raw.exec("BEGIN");
      try {
        await fn();
        raw.exec("COMMIT");
      } catch (e) {
        raw.exec("ROLLBACK");
        throw e;
      }
    },
  };
  return db as unknown as SQLiteDatabase;
}

export function openNodeDb(): { raw: NodeDb; db: SQLiteDatabase } {
  const raw = new DatabaseSync(":memory:");
  raw.exec("PRAGMA foreign_keys = ON;");
  return { raw, db: adapt(raw) };
}


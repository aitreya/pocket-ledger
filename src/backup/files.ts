import * as SQLite from "expo-sqlite";
import { Directory, File } from "expo-file-system";
import { META_TABLE } from "./format";

/**
 * Native-side helpers shared by export, inspect and restore. Temporary and
 * snapshot databases live under the SQLite directory (a plain path on both
 * platforms, persistent, and where expo-sqlite is guaranteed to open files).
 */

/** Scratch space for in-progress exports and staged restore candidates. */
export const WORK_DIR = `${SQLite.defaultDatabaseDirectory}/backup-work`;
/** Holds the pre-restore safety snapshot that "Undo last restore" uses. */
export const SNAPSHOT_DIR = `${SQLite.defaultDatabaseDirectory}/backup-snapshots`;

export const EXPORT_TMP_NAME = "export.tmp.db";
export const CANDIDATE_NAME = "restore-candidate.db";
export const SNAPSHOT_NAME = "pre-restore.db";
const SNAPSHOT_TMP_NAME = "pre-restore.tmp.db";

const toUri = (path: string): string =>
  path.startsWith("file://") ? path : `file://${path}`;

/** A file inside `dir`, a plain path (expo-file-system wants `file://` URIs). */
export function fileAt(dir: string, name: string): File {
  return new File(toUri(`${dir}/${name}`));
}

export function ensureDir(dir: string): void {
  new Directory(toUri(dir)).create({ intermediates: true, idempotent: true });
}

/** Deletes a database file and any journal sidecars. Only call on closed DBs. */
export function deleteDbFiles(dir: string, name: string): void {
  for (const suffix of ["", "-wal", "-shm", "-journal"]) {
    const f = fileAt(dir, name + suffix);
    if (f.exists) f.delete();
  }
}

/** Opens a database file that isn't the app's main connection. */
export function openAt(dir: string, name: string): Promise<SQLite.SQLiteDatabase> {
  return SQLite.openDatabaseAsync(name, undefined, dir);
}

/** Every user table in `db` (excluding SQLite internals and the meta table). */
export async function listTables(db: SQLite.SQLiteDatabase): Promise<string[]> {
  const rows = await db.getAllAsync<{ name: string }>(
    `SELECT name FROM sqlite_master
      WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name <> ?
      ORDER BY name`,
    [META_TABLE]
  );
  return rows.map((r) => r.name);
}

export async function tableExists(
  db: SQLite.SQLiteDatabase,
  name: string
): Promise<boolean> {
  const row = await db.getFirstAsync<{ n: number }>(
    "SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'table' AND name = ?",
    [name]
  );
  return (row?.n ?? 0) > 0;
}

/** Row count per table. Table names come from sqlite_master, so quoting is safe. */
export async function countTables(
  db: SQLite.SQLiteDatabase
): Promise<Record<string, number>> {
  const counts: Record<string, number> = {};
  for (const table of await listTables(db)) {
    const row = await db.getFirstAsync<{ n: number }>(
      `SELECT COUNT(*) AS n FROM "${table.replace(/"/g, '""')}"`
    );
    counts[table] = row?.n ?? 0;
  }
  return counts;
}

export async function schemaVersionOf(db: SQLite.SQLiteDatabase): Promise<number> {
  const row = await db.getFirstAsync<{ user_version: number }>("PRAGMA user_version");
  return row?.user_version ?? 0;
}

export async function transactionRange(
  db: SQLite.SQLiteDatabase
): Promise<{ min: number | null; max: number | null }> {
  if (!(await tableExists(db, "transactions"))) return { min: null, max: null };
  const row = await db.getFirstAsync<{ min: number | null; max: number | null }>(
    "SELECT MIN(timestamp) AS min, MAX(timestamp) AS max FROM transactions"
  );
  return { min: row?.min ?? null, max: row?.max ?? null };
}

/**
 * Copies `source` into a fresh standalone file `dir/name` using SQLite's online
 * backup (a consistent snapshot, WAL contents included), then switches the copy
 * to rollback-journal mode so it's one self-contained file with no `-wal`
 * sidecar. `finalize` runs on the copy before it's closed. Returns nothing —
 * the file is closed and complete when this resolves.
 */
export async function snapshotTo(
  source: SQLite.SQLiteDatabase,
  dir: string,
  name: string,
  finalize?: (copy: SQLite.SQLiteDatabase) => Promise<void>
): Promise<void> {
  deleteDbFiles(dir, name);
  const copy = await openAt(dir, name);
  try {
    await SQLite.backupDatabaseAsync({ sourceDatabase: source, destDatabase: copy });
    await copy.execAsync("PRAGMA journal_mode = DELETE;");
    if (finalize) await finalize(copy);
  } catch (e) {
    await copy.closeAsync().catch(() => {});
    deleteDbFiles(dir, name);
    throw e;
  }
  await copy.closeAsync();
}

/**
 * Writes the "Undo last restore" snapshot of `db`. Built under a temp name and
 * moved into place only once complete, so a failure never clobbers the
 * previous good snapshot with a partial one.
 */
export async function writeSafetySnapshot(db: SQLite.SQLiteDatabase): Promise<void> {
  await snapshotTo(db, SNAPSHOT_DIR, SNAPSHOT_TMP_NAME);
  deleteDbFiles(SNAPSHOT_DIR, SNAPSHOT_NAME);
  fileAt(SNAPSHOT_DIR, SNAPSHOT_TMP_NAME).moveSync(fileAt(SNAPSHOT_DIR, SNAPSHOT_NAME));
}

export function hasSafetySnapshot(): boolean {
  try {
    return fileAt(SNAPSHOT_DIR, SNAPSHOT_NAME).exists;
  } catch {
    return false;
  }
}

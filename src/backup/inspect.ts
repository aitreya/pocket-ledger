import type { SQLiteDatabase } from "expo-sqlite";
import { File, FileMode } from "expo-file-system";
import { getDb } from "@/db/client";
import { LATEST_VERSION } from "@/db/migrations";
import {
  BackupError,
  type BackupMeta,
  compatibilityProblem,
  decodeMeta,
  hasSqliteHeader,
  META_TABLE,
  REQUIRED_TABLES,
  SQLITE_HEADER_LENGTH,
} from "./format";
import {
  CANDIDATE_NAME,
  countTables,
  deleteDbFiles,
  ensureDir,
  fileAt,
  openAt,
  schemaVersionOf,
  tableExists,
  WORK_DIR,
} from "./files";

export interface BackupInspection {
  meta: BackupMeta;
  /** Row counts in the backup, per table. */
  counts: Record<string, number>;
  /** Row counts on this device right now, for the "replaces" comparison. */
  current: Record<string, number>;
}

function readHeader(file: File): Uint8Array {
  const handle = file.open(FileMode.ReadOnly);
  try {
    return handle.readBytes(SQLITE_HEADER_LENGTH);
  } finally {
    handle.close();
  }
}

/**
 * Checks that an open database is a Ledger backup this app can restore. Throws
 * a BackupError naming the first problem found. Read-only.
 */
export async function validateBackupDb(
  db: SQLiteDatabase
): Promise<{ meta: BackupMeta; counts: Record<string, number> }> {
  let healthy = false;
  try {
    const rows = await db.getAllAsync<Record<string, string>>("PRAGMA quick_check");
    healthy = rows.length === 1 && Object.values(rows[0])[0] === "ok";
  } catch {
    // "file is not a database", truncated file, etc.
  }
  if (!healthy) throw new BackupError("damaged");

  if (!(await tableExists(db, META_TABLE))) throw new BackupError("not-backup");
  const meta = decodeMeta(
    await db.getAllAsync<{ key: string; value: string | null }>(
      `SELECT key, value FROM ${META_TABLE}`
    )
  );
  if (!meta) throw new BackupError("not-backup");

  // The file header is the truth for what migrations will see, not the meta copy.
  const schemaVersion = await schemaVersionOf(db);
  const problem = compatibilityProblem(meta.formatVersion, schemaVersion, LATEST_VERSION);
  if (problem) throw new BackupError(problem);

  for (const table of REQUIRED_TABLES) {
    if (!(await tableExists(db, table))) throw new BackupError("incomplete");
  }
  const counts = await countTables(db);
  if (!counts.profiles) throw new BackupError("incomplete");

  return { meta: { ...meta, schemaVersion, counts }, counts };
}

/** Drops whatever inspectBackup() staged (call when the user backs out). */
export function discardStagedBackup(): void {
  deleteDbFiles(WORK_DIR, CANDIDATE_NAME);
}

/**
 * Stages the picked file as the restore candidate and describes it, without
 * touching live data. The staged copy is what restoreStagedBackup() applies, so
 * the user restores exactly the file they reviewed.
 */
export async function inspectBackup(uri: string): Promise<BackupInspection> {
  const picked = new File(uri);
  if (!hasSqliteHeader(readHeader(picked))) throw new BackupError("not-backup");

  discardStagedBackup();
  ensureDir(WORK_DIR);
  await picked.copy(fileAt(WORK_DIR, CANDIDATE_NAME), { overwrite: true });

  let candidate: SQLiteDatabase | null = null;
  try {
    candidate = await openAt(WORK_DIR, CANDIDATE_NAME);
    const { meta, counts } = await validateBackupDb(candidate);
    const current = await countTables(await getDb());
    return { meta, counts, current };
  } catch (e) {
    await candidate?.closeAsync().catch(() => {});
    candidate = null;
    discardStagedBackup();
    throw e;
  } finally {
    await candidate?.closeAsync().catch(() => {});
  }
}

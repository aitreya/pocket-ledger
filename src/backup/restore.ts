import * as SQLite from "expo-sqlite";
import { kvSet } from "@/dao/kv";
import { getDb, prepareDb } from "@/db/client";
import { LAST_BACKUP_KEY } from "./export";
import type { BackupMeta } from "./format";
import { META_TABLE } from "./format";
import {
  CANDIDATE_NAME,
  deleteDbFiles,
  fileAt,
  hasSafetySnapshot,
  openAt,
  SNAPSHOT_DIR,
  SNAPSHOT_NAME,
  WORK_DIR,
  writeSafetySnapshot,
} from "./files";
import { discardStagedBackup, validateBackupDb } from "./inspect";
import { withMaintenance } from "./lock";

export { hasSafetySnapshot };

/**
 * Overwrites the live database with `source` in one SQLite online-backup pass,
 * keeping the app's singleton connection open (no file swapping, no -wal/-shm
 * juggling), then re-runs pragmas + migrations + seeds so an older backup is
 * brought up to the current schema exactly as an app upgrade would.
 */
async function replaceLiveDb(
  db: SQLite.SQLiteDatabase,
  source: SQLite.SQLiteDatabase
): Promise<void> {
  await SQLite.backupDatabaseAsync({ sourceDatabase: source, destDatabase: db });
  await prepareDb(db);
  await db.execAsync(`DROP TABLE IF EXISTS ${META_TABLE}`);
  await db.execAsync("PRAGMA wal_checkpoint(TRUNCATE);");
}

async function restoreFromSnapshot(db: SQLite.SQLiteDatabase): Promise<void> {
  const snapshot = await openAt(SNAPSHOT_DIR, SNAPSHOT_NAME);
  try {
    await replaceLiveDb(db, snapshot);
  } finally {
    await snapshot.closeAsync().catch(() => {});
  }
}

/**
 * Replaces ALL data with the backup staged by inspectBackup(). A safety
 * snapshot of the current data is written first; if anything fails after the
 * live database starts changing, that snapshot is put back automatically.
 */
export async function restoreStagedBackup(): Promise<BackupMeta> {
  return withMaintenance(async () => {
    // Opening a missing file would silently create an empty database.
    if (!fileAt(WORK_DIR, CANDIDATE_NAME).exists) {
      throw new Error("The backup file is no longer available. Pick it again.");
    }
    const source = await openAt(WORK_DIR, CANDIDATE_NAME);
    let meta: BackupMeta;
    try {
      // Re-check: the staged file is what we're about to trust with everything.
      ({ meta } = await validateBackupDb(source));
      const db = await getDb();
      await writeSafetySnapshot(db);
      try {
        await replaceLiveDb(db, source);
      } catch (e) {
        const reason = e instanceof Error ? e.message : String(e);
        try {
          await restoreFromSnapshot(db);
        } catch {
          throw new Error(
            `Restore failed (${reason}), and your previous data couldn't be put back automatically. Use Advanced → Undo last restore.`
          );
        }
        throw new Error(`Restore failed (${reason}). Your previous data was put back.`);
      }
    } finally {
      await source.closeAsync().catch(() => {});
      discardStagedBackup();
    }
    // This data is now exactly as protected as the backup it came from.
    await kvSet(LAST_BACKUP_KEY, String(meta.exportedAt));
    return meta;
  });
}

/** Puts back the data as it was right before the last restore. */
export async function undoLastRestore(): Promise<void> {
  return withMaintenance(async () => {
    if (!hasSafetySnapshot()) throw new Error("There's no restore to undo.");
    await restoreFromSnapshot(await getDb());
    deleteDbFiles(SNAPSHOT_DIR, SNAPSHOT_NAME);
  });
}

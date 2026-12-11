import Constants from "expo-constants";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { Platform } from "react-native";
import { kvGetNumber, kvSet } from "@/dao/kv";
import { getDb } from "@/db/client";
import {
  BACKUP_FILE_PREFIX,
  BACKUP_FORMAT,
  BACKUP_FORMAT_VERSION,
  type BackupMeta,
  backupFileName,
  encodeMeta,
  META_TABLE,
} from "./format";
import {
  countTables,
  deleteDbFiles,
  EXPORT_TMP_NAME,
  fileAt,
  schemaVersionOf,
  snapshotTo,
  transactionRange,
  WORK_DIR,
} from "./files";
import { withMaintenance } from "./lock";

export const LAST_BACKUP_KEY = "backup:lastAt";

export interface CreatedBackup {
  fileName: string;
  /** `file://` URI of the finished backup in the cache directory. */
  uri: string;
  meta: BackupMeta;
}

/** Epoch ms of the most recent backup this device's data is covered by, or null. */
export async function getLastBackupAt(): Promise<number | null> {
  const v = await kvGetNumber(LAST_BACKUP_KEY, 0);
  return v > 0 ? v : null;
}

/** Removes earlier backups left in the cache by previous shares. */
function clearCachedBackups(): void {
  for (const entry of Paths.cache.list()) {
    if (entry instanceof File && entry.name.startsWith(BACKUP_FILE_PREFIX)) {
      try {
        entry.delete();
      } catch {
        // Best effort — a stale cache file is harmless.
      }
    }
  }
}

/**
 * Snapshots the entire database — every table, every captured SMS, all
 * settings and bookmarks — into a `.ledgerbak` file in the cache directory.
 * Headless (no UI), so a future auto-backup can call it directly.
 */
export async function createBackup(): Promise<CreatedBackup> {
  return withMaintenance(async () => {
    const db = await getDb();
    const exportedAt = Date.now();
    let meta: BackupMeta | null = null;

    await snapshotTo(db, WORK_DIR, EXPORT_TMP_NAME, async (copy) => {
      // A restore interrupted before its cleanup could leave this behind.
      await copy.execAsync(`DROP TABLE IF EXISTS ${META_TABLE}`);
      const [counts, schemaVersion, range] = await Promise.all([
        countTables(copy),
        schemaVersionOf(copy),
        transactionRange(copy),
      ]);
      meta = {
        format: BACKUP_FORMAT,
        formatVersion: BACKUP_FORMAT_VERSION,
        schemaVersion,
        appVersion: Constants.expoConfig?.version ?? "unknown",
        platform: Platform.OS,
        exportedAt,
        counts,
        txMinTs: range.min,
        txMaxTs: range.max,
      };
      await copy.execAsync(
        `CREATE TABLE ${META_TABLE} (key TEXT PRIMARY KEY NOT NULL, value TEXT)`
      );
      await copy.withTransactionAsync(async () => {
        for (const [key, value] of encodeMeta(meta!)) {
          await copy.runAsync(
            `INSERT INTO ${META_TABLE} (key, value) VALUES (?, ?)`,
            [key, value]
          );
        }
      });
    });

    const fileName = backupFileName(new Date(exportedAt));
    try {
      clearCachedBackups();
      const out = new File(Paths.cache, fileName);
      await fileAt(WORK_DIR, EXPORT_TMP_NAME).copy(out, { overwrite: true });
      await kvSet(LAST_BACKUP_KEY, String(exportedAt));
      return { fileName, uri: out.uri, meta: meta! };
    } finally {
      deleteDbFiles(WORK_DIR, EXPORT_TMP_NAME);
    }
  });
}

/** Opens the native share sheet so the user can save the backup anywhere. */
export async function shareBackup(backup: CreatedBackup): Promise<void> {
  if (!(await Sharing.isAvailableAsync())) {
    throw new Error("Sharing isn't available on this device.");
  }
  await Sharing.shareAsync(backup.uri, {
    mimeType: "application/octet-stream",
    dialogTitle: "Save Ledger backup",
    UTI: "public.data",
  });
}

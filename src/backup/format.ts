import { format } from "date-fns";

/**
 * Pure helpers for the `.ledgerbak` format — no DB, no native code, so it is
 * fully unit-testable.
 *
 * A `.ledgerbak` is a plain SQLite file: a snapshot of the whole app database
 * plus one extra table, `_backup_meta`, that exists only in the backup copy. It
 * identifies the file as ours and describes it without touching live data.
 */

export const BACKUP_FORMAT = "ledger-backup";
/** Bump only if the container itself changes (e.g. encryption). */
export const BACKUP_FORMAT_VERSION = 1;
export const BACKUP_EXTENSION = ".ledgerbak";
export const BACKUP_FILE_PREFIX = "ledger-backup-";
export const META_TABLE = "_backup_meta";

/** Tables a restore can't do without; anything else may legitimately be empty. */
export const REQUIRED_TABLES = ["profiles", "categories", "transactions", "app_kv"];

/** Every SQLite file starts with these 16 bytes. */
const SQLITE_HEADER = "SQLite format 3\0";
export const SQLITE_HEADER_LENGTH = SQLITE_HEADER.length;

export interface BackupMeta {
  format: string;
  formatVersion: number;
  /** PRAGMA user_version of the snapshot. */
  schemaVersion: number;
  appVersion: string;
  platform: string;
  /** Epoch ms. */
  exportedAt: number;
  /** Row count per table (every table except the meta table). */
  counts: Record<string, number>;
  txMinTs: number | null;
  txMaxTs: number | null;
}

export type BackupProblem =
  | "not-backup"
  | "damaged"
  | "incomplete"
  | "newer-version"
  | "newer-format";

const PROBLEM_MESSAGES: Record<BackupProblem, string> = {
  "not-backup": "This isn't a Ledger backup file.",
  damaged: "This backup file is damaged and can't be restored.",
  incomplete: "This backup is missing data and can't be restored.",
  "newer-version":
    "This backup was made by a newer version of the app. Update the app, then try again.",
  "newer-format":
    "This backup uses a newer backup format. Update the app, then try again.",
};

/** A backup the app refuses to restore, with a user-facing message. */
export class BackupError extends Error {
  constructor(public readonly problem: BackupProblem) {
    super(PROBLEM_MESSAGES[problem]);
    this.name = "BackupError";
  }
}

/** `ledger-backup-2026-10-10-1432.ledgerbak` (local time). */
export function backupFileName(at: Date): string {
  return `${BACKUP_FILE_PREFIX}${format(at, "yyyy-MM-dd-HHmm")}${BACKUP_EXTENSION}`;
}

/** True if `bytes` begins with the SQLite file header. */
export function hasSqliteHeader(bytes: Uint8Array): boolean {
  if (bytes.length < SQLITE_HEADER_LENGTH) return false;
  for (let i = 0; i < SQLITE_HEADER_LENGTH; i++) {
    if (bytes[i] !== SQLITE_HEADER.charCodeAt(i)) return false;
  }
  return true;
}

/** Meta → key/value rows for the `_backup_meta` table. */
export function encodeMeta(meta: BackupMeta): [string, string][] {
  return [
    ["format", meta.format],
    ["format_version", String(meta.formatVersion)],
    ["schema_version", String(meta.schemaVersion)],
    ["app_version", meta.appVersion],
    ["platform", meta.platform],
    ["exported_at", String(meta.exportedAt)],
    ["counts_json", JSON.stringify(meta.counts)],
    ["tx_min_ts", meta.txMinTs == null ? "" : String(meta.txMinTs)],
    ["tx_max_ts", meta.txMaxTs == null ? "" : String(meta.txMaxTs)],
  ];
}

const toInt = (v: string | null | undefined): number | null => {
  if (v == null || v === "") return null;
  const n = Number(v);
  return Number.isInteger(n) ? n : null;
};

/**
 * Key/value rows → meta. Returns null when the rows don't describe a Ledger
 * backup (wrong/missing format marker or unreadable required fields).
 */
export function decodeMeta(
  rows: { key: string; value: string | null }[]
): BackupMeta | null {
  const kv = new Map(rows.map((r) => [r.key, r.value]));
  if (kv.get("format") !== BACKUP_FORMAT) return null;

  const formatVersion = toInt(kv.get("format_version"));
  const schemaVersion = toInt(kv.get("schema_version"));
  const exportedAt = toInt(kv.get("exported_at"));
  if (formatVersion == null || schemaVersion == null || exportedAt == null) {
    return null;
  }

  let counts: Record<string, number> = {};
  try {
    const parsed = JSON.parse(kv.get("counts_json") ?? "{}");
    if (parsed && typeof parsed === "object") counts = parsed;
  } catch {
    // Counts are informational only; a bad blob shouldn't block a restore.
  }

  return {
    format: BACKUP_FORMAT,
    formatVersion,
    schemaVersion,
    appVersion: kv.get("app_version") ?? "unknown",
    platform: kv.get("platform") ?? "unknown",
    exportedAt,
    counts,
    txMinTs: toInt(kv.get("tx_min_ts")),
    txMaxTs: toInt(kv.get("tx_max_ts")),
  };
}

/**
 * Whether this app can restore a backup with the given container format and
 * schema version. Older schemas are fine (migrations bring them up); newer ones
 * are refused — we never down-migrate.
 */
export function compatibilityProblem(
  formatVersion: number,
  schemaVersion: number,
  latestSchemaVersion: number
): BackupProblem | null {
  if (formatVersion > BACKUP_FORMAT_VERSION) return "newer-format";
  if (schemaVersion > latestSchemaVersion) return "newer-version";
  return null;
}

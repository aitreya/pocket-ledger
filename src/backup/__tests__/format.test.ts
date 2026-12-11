import {
  BACKUP_FORMAT,
  BACKUP_FORMAT_VERSION,
  BackupError,
  type BackupMeta,
  backupFileName,
  compatibilityProblem,
  decodeMeta,
  encodeMeta,
  hasSqliteHeader,
} from "@/backup/format";

const META: BackupMeta = {
  format: BACKUP_FORMAT,
  formatVersion: BACKUP_FORMAT_VERSION,
  schemaVersion: 7,
  appVersion: "1.2.0",
  platform: "android",
  exportedAt: 1_760_000_000_000,
  counts: { transactions: 1284, raw_messages: 5120, profiles: 1 },
  txMinTs: 1_735_000_000_000,
  txMaxTs: 1_759_000_000_000,
};

const rowsOf = (meta: BackupMeta) =>
  encodeMeta(meta).map(([key, value]) => ({ key, value }));

describe("backupFileName", () => {
  it("stamps local date and time with the .ledgerbak extension", () => {
    expect(backupFileName(new Date(2026, 9, 10, 14, 32))).toBe(
      "ledger-backup-2026-10-10-1432.ledgerbak"
    );
  });
});

describe("hasSqliteHeader", () => {
  const header = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0));

  it("accepts the SQLite magic", () => {
    expect(hasSqliteHeader(header("SQLite format 3\0"))).toBe(true);
  });

  it("rejects other content and short files", () => {
    expect(hasSqliteHeader(header("date,amount,type"))).toBe(false);
    expect(hasSqliteHeader(header("SQLite"))).toBe(false);
    expect(hasSqliteHeader(new Uint8Array())).toBe(false);
  });
});

describe("encodeMeta / decodeMeta", () => {
  it("round-trips", () => {
    expect(decodeMeta(rowsOf(META))).toEqual(META);
  });

  it("round-trips an empty ledger (no transaction range)", () => {
    const empty = { ...META, counts: { profiles: 1 }, txMinTs: null, txMaxTs: null };
    expect(decodeMeta(rowsOf(empty))).toEqual(empty);
  });

  it("rejects a foreign format marker", () => {
    const rows = rowsOf(META).map((r) =>
      r.key === "format" ? { ...r, value: "something-else" } : r
    );
    expect(decodeMeta(rows)).toBeNull();
  });

  it("rejects missing required fields", () => {
    expect(decodeMeta(rowsOf(META).filter((r) => r.key !== "schema_version"))).toBeNull();
    expect(decodeMeta([])).toBeNull();
  });

  it("tolerates a corrupt counts blob", () => {
    const rows = rowsOf(META).map((r) =>
      r.key === "counts_json" ? { ...r, value: "{oops" } : r
    );
    expect(decodeMeta(rows)?.counts).toEqual({});
  });
});

describe("compatibilityProblem", () => {
  it("allows the current and older schemas (migrations bring them up)", () => {
    expect(compatibilityProblem(1, 7, 7)).toBeNull();
    expect(compatibilityProblem(1, 3, 7)).toBeNull();
  });

  it("refuses a newer schema", () => {
    expect(compatibilityProblem(1, 8, 7)).toBe("newer-version");
  });

  it("refuses a newer container format", () => {
    expect(compatibilityProblem(BACKUP_FORMAT_VERSION + 1, 7, 7)).toBe("newer-format");
  });
});

describe("BackupError", () => {
  it("carries the problem code and a user-facing message", () => {
    const e = new BackupError("newer-version");
    expect(e.problem).toBe("newer-version");
    expect(e.message).toMatch(/newer version/);
  });
});

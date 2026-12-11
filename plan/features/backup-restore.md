# Full Backup & Restore — Cross-Phase Feature

> A lossless backup of **everything** in the app — every table, every captured
> SMS, every setting and bookmark — as a single file the user can save anywhere
> (Drive, Files, USB) and restore on a new device or after a reinstall.
>
> **Why this matters here:** the app is sideloaded. Android Auto Backup
> (`allowBackup="true"` is already set) may or may not run, caps at 25 MB, and is
> opaque. Until there's a backup the user controls, a reinstall or new phone means
> total data loss.

---

## 0. Backup ≠ CSV Export

| | CSV Export / Import | Full Backup (this doc) |
| :--- | :--- | :--- |
| Purpose | spreadsheets, moving rows between profiles | restore the app exactly |
| Scope | one profile, flat rows | the whole database |
| Fidelity | **lossy** — no splits, people, accounts, routes, rules, SMS, settings | **lossless** |
| Format | `.csv` | `.ledgerbak` (a SQLite file) |

The CSV "app" format comments/hint currently imply it round-trips losslessly as
a backup. It doesn't (splits, accounts, SMS are dropped) — reword that copy to
point at Backup.

---

## 1. Format Decision — SQLite file snapshot

All app state lives in `ledger.db`: there is no AsyncStorage / SecureStore /
loose files. Settings, seed flags and SMS bookmarks are rows in `app_kv`. So
"everything" = the whole database, and the backup **is** the database.

| | JSON dump (rejected) | SQLite snapshot ✅ |
| :--- | :--- | :--- |
| Lossless | only if a hand-kept table list stays in sync — a forgotten table silently drops data | always, including tables added in future versions |
| Old backup → new app | custom column-mapping per version | open it and run the normal `migrate()` — the same path every app upgrade takes |
| Large DBs (thousands of SMS) | every row passes through JS memory | copied natively, page by page |
| Code size | large | small |

**Mechanism** (expo-sqlite v56, documented):

```ts
SQLite.backupDatabaseAsync({
  sourceDatabase, sourceDatabaseName: "main",
  destDatabase,   destDatabaseName:   "main",
});
```

SQLite's online backup API — a consistent snapshot, WAL contents included. The
same call serves both directions: **export** (live → new file) and **restore**
(validated file → live connection).

### 1.1 The `.ledgerbak` file

Filename: `ledger-backup-YYYY-MM-DD-HHmm.ledgerbak`.

A plain SQLite file (journal mode DELETE, no `-wal` sidecar) containing all app
tables plus one table that exists **only in the backup copy**:

```sql
CREATE TABLE _backup_meta (key TEXT PRIMARY KEY NOT NULL, value TEXT);
-- format          'ledger-backup'
-- format_version  '1'
-- schema_version  PRAGMA user_version at export time
-- app_version     Constants.expoConfig.version
-- platform        'android' | 'ios'
-- exported_at     epoch ms
-- counts_json     {"transactions":1284,"raw_messages":5120,...}  (every table)
-- tx_min_ts / tx_max_ts
```

`_backup_meta` lets the restore screen describe the file without touching live
data, and rejects arbitrary `.db` files. It's dropped after a restore.

---

## 2. What's Included

**Everything — no toggles.**

| Data | Notes |
| :--- | :--- |
| profiles, categories, tags, accounts, people | reference data |
| transactions, transaction_tags, transaction_splits | the ledger + split balances |
| raw_messages | all captured SMS — needed for Re-process and hash dedup |
| merchant_routes (incl. LEARNED), parsing_rules (incl. USER), sender_allowlist | automation config |
| app_kv | automation toggles, `seed:*:done` flags (so a restore doesn't re-seed rules the user deleted), `ingestion:lastReadAt:*` (so a new phone doesn't re-ingest old SMS), suggestion snoozes |

**Can't be backed up (OS level):** the SMS permission grant. After restore, if
automation is on but permission is missing, prompt for it (§5 step 7).

---

## 3. Export Flow

```
Settings → Backup & Restore
┌─────────────────────────────────────────┐
│  BACKUP & RESTORE                         │
│  ☁  Back up everything                   │
│     Last backup: 3 days ago             › │
│  ⟲  Restore from backup                 › │
└─────────────────────────────────────────┘
```

New Settings section placed **above** "Import & Export". Native only (the
`directory` arg of `openDatabaseAsync` isn't supported on web).

`exportBackup()` — `src/backup/export.ts`, headless (no UI deps) so a future
auto-backup can call it:

1. Acquire the maintenance lock (§6).
2. `getDb()`; open dest DB `backup-tmp.ledgerbak` in a temp directory.
3. `backupDatabaseAsync(main → dest)`.
4. On dest: `PRAGMA journal_mode = DELETE`, `CREATE TABLE _backup_meta`, insert
   meta + per-table counts.
5. Close dest; rename to the dated filename; `Sharing.shareAsync` (same pattern
   as `lib/export.ts`).
6. Stamp `backup:lastAt` in `app_kv` → Settings subtitle.
7. Release lock; delete the temp file.

---

## 4. Restore Flow — Inspect

Phases: **pick → inspect → confirm → restoring → done**.

`inspectBackup(uri)` — `src/backup/inspect.ts`, read-only, no live-data writes:

1. `DocumentPicker.getDocumentAsync({ type: "*/*", copyToCacheDirectory: true })`
   — custom extensions have no MIME type, so validate by content, not name.
2. Sniff the first 16 bytes: `SQLite format 3\0` → plain backup. (Phase 2: the
   encrypted magic → ask for passphrase, §7.)
3. Copy into `defaultDatabaseDirectory` as `restore-candidate.db`; open it as a
   second connection.
4. Validate — first failure wins, each with a specific message:

| Check | Failure message |
| :--- | :--- |
| `_backup_meta` exists, `format = 'ledger-backup'` | "This isn't a Ledger backup." |
| `PRAGMA integrity_check` = `ok` | "This backup file is damaged." |
| `PRAGMA foreign_key_check` empty | "This backup file is damaged." |
| `user_version <= LATEST_VERSION` | "Made by a newer app version — update the app first." (never down-migrate) |
| core tables exist, ≥ 1 profile | "This backup is incomplete." |

5. Return a summary for the confirm screen:

```
┌─────────────────────────────────────────┐
│  Restore backup                           │
│  From 4 Oct 2026 · app 1.2.0              │
│  1,284 transactions · Jan 2025 – Oct 2026 │
│  6 people · 41 open splits                │
│  5,120 SMS · 37 routes · 12 custom rules  │
│                                          │
│  On this device now: 902 transactions     │
│  ⚠ This replaces ALL data on this device. │
│  [ Cancel ]              [ Restore ]      │
└─────────────────────────────────────────┘
```

Confirm with two alerts, matching "Wipe all data" in `advanced.tsx`.

---

## 5. Restore Flow — Apply

`restoreBackup()` — `src/backup/restore.ts`:

1. Acquire the maintenance lock; close the Review popup.
2. **Safety snapshot:** `backupDatabaseAsync(main → <documents>/backups/pre-restore.ledgerbak)`.
   This is the undo; kept until the next restore overwrites it.
3. `backupDatabaseAsync(candidate → main)` — replaces the live DB in one
   operation. No file swapping, no `-wal`/`-shm` juggling, and the singleton
   connection in `client.ts` stays valid.
4. Re-apply connection pragmas (`journal_mode = WAL`, `foreign_keys = ON`), then
   `prepareDb(db)` (migrate + all seed steps — see §8). An older backup is
   migrated up and receives exactly the seed retrofits it's missing, because its
   `seed:*:done` flags came with it.
5. `DROP TABLE IF EXISTS _backup_meta`; `PRAGMA wal_checkpoint(TRUNCATE)`; close
   and delete the candidate.
6. `reloadAppState()`:
   - `metaStore.loadAll()`
   - `ledgerStore.setProfileId((await getDefaultProfile()).id)` — the previous
     profile id may not exist in the restored data
   - `automationStore.load()`, `reviewStore.refresh()`, `bumpRefresh()`
   - `router.replace("/")`
7. If `automation:enabled` but SMS permission isn't granted → prompt.
8. Release lock; run foreground ingestion once. Restored `lastReadAt` bookmarks +
   the `raw_messages.hash` UNIQUE constraint prevent double-ingesting.
9. Toast: "Restored 1,284 transactions." Stamp `backup:lastRestoreAt`.

**Failure handling:**
- Fails before step 3 → nothing was written; show the error.
- Fails at/after step 3 → automatically restore from the safety snapshot through
  the same path, then show the error.

**Undo:** Advanced → "Undo last restore" (visible while `pre-restore.ledgerbak`
exists) runs steps 3–9 using the snapshot as the source.

---

## 6. Pitfalls Specific to This Codebase

- **AppState fires on returning from the picker / share sheet.** `_layout.tsx`
  runs `runForegroundIngestion()` on every `active` event, which would write to
  the DB mid-restore. Add a maintenance flag (`src/backup/lock.ts`) that
  `foreground.ts` checks and bails on.
- **`smsOnOpen.pendingReadAt`** is module-level staged state. No reset needed:
  the lock waits for any in-flight drain (`ingestionEngine.whenIdle()`), and a
  drain either commits it or leaves it to be overwritten by the next `fetch()`.
- **`init()` in `client.ts`** does open + pragmas + migrate + seed in one go.
  Split it so restore can re-run migrate + seed on the existing connection.
- **Paths:** `openDatabaseAsync(name, options, directory)` takes a directory
  path. Verify whether `Paths.cache.uri` needs the `file://` prefix stripped;
  using `defaultDatabaseDirectory` for temp DBs sidesteps it.
- **Platform:** hide the section on web.

---

## 7. Encryption — Phase 2 (designed for now)

expo-crypto v56 provides **AES-GCM** (`aesEncryptAsync`, `aesDecryptAsync`,
`AESEncryptionKey.import`, `AESSealedData`) but **no KDF** (no PBKDF2/scrypt).

- Add `@noble/hashes` (pure JS, audited) for scrypt or PBKDF2-SHA256 to derive a
  256-bit key from the passphrase.
- File layout: `LEDGERBAK-ENC1` magic | u32 header length | JSON header
  `{ kdf, salt, params }` | AES-GCM `combined()` bytes of the whole SQLite file.
- Inspect sniffs the magic → asks for passphrase → decrypts to the candidate
  file → continues the normal validation.
- Wrong passphrase → GCM auth failure → clean error, zero writes.
- No recovery: the passphrase is never stored; say so bluntly in the UI.
- Rejected alternative: SQLCipher (`useSQLCipher` + `sqlcipher_export`) — swaps
  the native SQLite build for every user just to encrypt one file.

---

## 8. Files

| File | Change |
| :--- | :--- |
| `src/db/client.ts` | split `init()` → `openDb()` + exported `prepareDb(db)`; export `DB_NAME` |
| `src/backup/format.ts` | constants, filename, meta read/write, magic-byte sniffing (pure, unit-tested) |
| `src/backup/lock.ts` | maintenance flag |
| `src/backup/export.ts` | `exportBackup()` |
| `src/backup/inspect.ts` | `inspectBackup(uri)` → summary or typed error |
| `src/backup/restore.ts` | `restoreBackup()`, `undoLastRestore()` |
| `src/backup/reloadAppState.ts` | re-hydrate all stores after a restore |
| `src/ingestion/foreground.ts` | respect the lock |
| `src/ingestion/engine.ts` | `whenIdle()` so the lock can wait out an in-flight drain |
| `src/backup/files.ts` | temp/snapshot paths, table counts, `snapshotTo()` |
| `src/features/backup/afterRestore.ts` | reload stores + SMS permission re-check |
| `src/features/backup/BackupSheet.tsx` | export UI |
| `src/features/backup/RestoreSheet.tsx` | pick / inspect / confirm / progress UI |
| `src/app/(tabs)/settings.tsx` | new "Backup & Restore" section; reword CSV hint |
| `src/app/advanced.tsx` | "Undo last restore" row |

---

## 9. Testing (data loss is the worst bug class)

Jest can't run expo-sqlite, so split it:

**Unit (`src/backup/__tests__`):** filename format, magic-byte sniffing, version
guard decisions, meta encode/decode, summary formatting.

**Device checklist:**
- [ ] Round trip: export → wipe → restore → identical row counts in every table.
- [ ] Exported file opens in a desktop SQLite viewer with no `-wal` needed.
- [ ] Restore a v6-era backup → migrates to v7, seed retrofits applied once.
- [ ] Backup with `user_version` > current is blocked before any write.
- [ ] Non-Ledger `.db`, truncated file, random file → specific rejection, zero writes.
- [ ] Kill the app mid-restore → either old or new data intact, never a mix.
- [ ] Undo last restore returns the pre-restore state.
- [ ] New phone: restore, grant SMS → first foreground creates no duplicates.
- [ ] Returning from picker/share sheet doesn't trigger ingestion mid-operation.
- [ ] 10k+ transactions with thousands of SMS completes without OOM.

---

## 10. Build Order

1. `client.ts` refactor (`prepareDb`) + maintenance lock + ingestion guard.
2. `exportBackup()` + "Back up everything" row + `last backup` stamp.
3. `inspectBackup()` + validation + read-only restore summary UI.
4. `restoreBackup()` — safety snapshot, apply, `prepareDb`, `reloadAppState`,
   permission re-check.
5. Undo last restore.
6. Unit tests + device checklist.
7. **Phase 2:** passphrase encryption (§7).
8. **Phase 3:** "It's been 2 weeks since your last backup" nudge; then optional
   auto-backup to a user-picked folder (Android SAF persistent folder access is
   not in the v56 file-system docs — research first).

---

### Decisions
1. **Format:** SQLite snapshot via `backupDatabaseAsync` (not JSON).
2. **Scope:** everything, no toggles — including raw SMS and `app_kv`.
3. **Restore mode:** replace-all + safety snapshot + undo. **No merge mode** —
   merging people, splits and seed-flag state correctly is a separate, much
   harder feature.
4. **Encryption:** phase 2, passphrase-based (AES-GCM + `@noble/hashes` KDF).
5. **Platform:** native only; Android is the primary target.

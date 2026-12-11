# Email Phase 2 — IMAP Source

> Part of [`multi-source-ingestion.md`](./multi-source-ingestion.md) §7 phase 2.
> Builds on phase 1 ([`email-phase1.md`](./email-phase1.md)), which made the
> pipeline channel-aware. Phase 2 is the part that actually fetches mail.
> Email rules (catalog templates) are phase 3.

---

## 1. Decisions

| # | Decision | Why |
|---|---|---|
| D1 | **Thin native, thick JS.** The Kotlin module is only a TLS socket that speaks IMAP framing: open, send one tagged command, read until its tagged reply (including `{n}` literals), close. Everything else (LOGIN, LIST, EXAMINE, SEARCH, FETCH parsing, MIME decoding) is TypeScript. | There is no Android toolchain on the dev machine, so native code can't be compiled or tested here. Keeping it ~200 lines with no third-party jars removes the Angus/Jakarta Mail packaging risks (duplicate `META-INF` files, `jakarta.activation` on Android) and lets Jest test the real protocol and MIME paths against fixtures and fake server transcripts. |
| D2 | **Own executor thread for socket I/O.** Native functions take a `Promise` and run on a single-thread executor owned by the module. | Expo dispatches `AsyncFunction` off the JS thread, but the docs don't promise a dedicated thread; blocking a shared queue for seconds of network I/O could stall other modules. One thread also serialises commands on the single session. |
| D3 | **Bytes cross the bridge as Latin-1 strings.** Literal bytes map 1:1 to chars; JS decodes quoted-printable/base64 and charsets (UTF-8, Latin-1, US-ASCII, Windows-1252) itself. | Correct for 8-bit UTF-8 bodies and for encoded ones, without `TextDecoder` (not guaranteed on Hermes). |
| D4 | **TLS only, port 993, hostname verified.** Socket created with the host name (SNI), then `HostnameVerifier` checks the certificate; no STARTTLS, no plaintext. | Gmail serves a placeholder certificate without SNI; Android's raw `SSLSocket` doesn't verify host names by itself. |
| D5 | **Read-only mailbox access.** `EXAMINE` (never `SELECT`), `BODY.PEEK[]`, no STORE/EXPUNGE/COPY commands exist in the client. | Syncing must never mark mail read or change anything. |
| D6 | **Mailbox:** the one with the `\All` special-use flag from `LIST "" "*"` (Gmail's All Mail, whatever its localised name), else `INBOX`. | Filters/labels that skip the inbox can't hide alerts. |
| D7 | **Server-side filter:** `UID SEARCH UID <last+1>:* OR FROM a OR FROM b …` built from the enabled EMAIL allowlist entries. Wildcard patterns use their longest literal piece (`*@hdfcbank.bank.in` → `FROM "@hdfcbank.bank.in"`); the prefilter then applies the exact pattern. | Non-bank mail is never downloaded. IMAP `FROM` is a substring match, so this is a superset of the allowlist. |
| D8 | **Download cap:** `BODY.PEEK[]<0.262144>` (first 256 KB) per message, 25 messages per FETCH, at most 200 messages per sync (oldest first; the bookmark advances so the next sync continues). | Statements with PDF attachments never download in full; the text parts come first in every sample. |
| D9 | **Bookmark:** `{ uidValidity, lastUid }` in `app_kv` (`email:imap:bookmark`), staged in `fetch()` and saved in `commit()` only after `processBatch` succeeds, like the SMS source. A `UIDVALIDITY` change falls back to `SINCE <last sync − 1 day>`; the raw-message hash drops repeats. | Never skips a message that wasn't stored. |
| D10 | **Connect = "from now" by default.** Connecting pins `lastUid = UIDNEXT − 1`. The connect screen offers *From now / Last 7 days / Last 30 days*, and a later **Fetch older emails** action runs a one-off `SINCE` search. | Mirrors SMS (forward-only by default) so connecting doesn't flood the review popup. |
| D11 | **Credentials:** the app password lives only in `expo-secure-store` (Android Keystore). `app_kv` holds the non-secret account (`email:imap:account`: host, port, address). The secure-store config plugin keeps SecureStore out of Android Auto Backup. Restoring an app backup on another phone brings the account but not the password, so the screen shows **Reconnect**. | Never in SQLite, never in backups, never in logs. |
| D12 | **Auth failures pause sync.** A `NO [AUTHENTICATIONFAILED]` (or any `NO` to LOGIN) sets `email:imap:authFailed`, and foreground sync stops until the user reconnects. Other errors are recorded (`email:imap:lastError`) and retried next foreground. | Repeated bad logins can get the Google account locked. |
| D13 | **Throttle:** foreground sync runs at most once per 60 s; **Sync now** bypasses it. | Rapid app switching shouldn't open an IMAP session each time. |
| D14 | **Message shape:** `sender` = bare From address, `subject` = decoded subject, `body` = `emailBodyText({ html, text })` cut to 8,000 chars, `receivedAt` = `Date` header (falls back to `INTERNALDATE`). | Matches what phase 1's prefilter, parser and matcher expect. The `Date` header is the bank's send time, which is what half-day resolution (ICICI) and dedup windows use. |
| D15 | **Email sender seeds** are inserted when email is connected (one-shot flag `seed:emailSenders:done`), not at app start. Labels equal the SMS labels (`HDFC Bank`, `slice`, `Bank of Baroda`, `ICICI Bank`, `YES Bank`) so `deriveBank` lands both channels on one account. | Seeds only matter once email is connected; keeps `db/client.ts` untouched. |
| D16 | **Enabled when** automation is on **and** an account is connected **and** not auth-paused. | Same master switch as SMS. |

## 2. Native module: `modules/expo-imap`

```
connect(host: String, port: Int, timeoutMs: Int): Promise<String>   // greeting line
command(command: String): Promise<{ status, text, responses: string[][] }>
close(): Promise<void>
```

- `command` adds the tag itself (`A1`, `A2`, …) and reads until the tagged line.
  Each untagged response is a segment array: even indexes are text, odd indexes
  are literal contents (`["* 3 FETCH (UID 9 BODY[]<0> {1234}", "<bytes>", ")"]`).
- Response cap 16 MB per command; error `ERR_IMAP_TOO_LARGE`.
- Error codes: `ERR_IMAP_CONNECT`, `ERR_IMAP_TLS`, `ERR_IMAP_TIMEOUT`,
  `ERR_IMAP_IO`, `ERR_IMAP_CLOSED`, `ERR_IMAP_TOO_LARGE`. Messages never contain
  command text (LOGIN carries the password).
- No logging of commands or responses.

## 3. JS layout

| File | Role |
|---|---|
| `src/ingestion/email/imap/transport.ts` | `ImapTransport` interface + native implementation over `@modules/expo-imap`. |
| `src/ingestion/email/imap/tokenize.ts` | IMAP response tokenizer: atoms, quoted strings, `NIL`, parenthesised lists, literals. |
| `src/ingestion/email/imap/client.ts` | `ImapClient`: `login`, `findAllMailbox`, `examine`, `searchUids`, `fetchRaw`, `logout`. Redacts LOGIN from errors. |
| `src/ingestion/email/imap/search.ts` | Search criteria + IMAP date formatting + allowlist-pattern → FROM terms. |
| `src/ingestion/email/mime.ts` | RFC 5322/2045 parsing: headers, RFC 2047 encoded words, multipart, QP/base64, charsets, `Date` parsing. |
| `src/ingestion/email/sync.ts` | `syncMailbox(...)`: the whole session (connect → login → mailbox → search → fetch → parse → logout), pure apart from the transport. Returns messages + next bookmark. |
| `src/ingestion/email/account.ts` | Account/bookmark/status in `app_kv`, password in SecureStore, `connectAccount`, `disconnectAccount`, `requestBackfill`. |
| `src/ingestion/sources/emailImap.ts` | `MessageSource` (`email-imap`) with throttle, staging, commit, status recording. |
| `src/db/seedEmailSenders.ts` | D15 seeds. |
| `src/app/automation/email.tsx` | Connect / status / Sync now / Fetch older / Disconnect. |

## 4. Tests

- `tokenize.test.ts`: atoms, quoted escapes, nested lists, NIL, literal segments.
- `mime.test.ts`: all 26 fixtures read as Latin-1 bytes give the same text as
  the phase 1 loader; multipart/alternative inside multipart/mixed with a PDF
  attachment skipped; an HTML attachment skipped; base64 and QP bodies;
  Windows-1252 and Latin-1; RFC 2047 subjects (B and Q, split words) and raw
  8-bit headers; truncated message (no closing boundary); RFC 5322 and
  INTERNALDATE date parsing.
- `tokenize.test.ts` also covers search: OR-tree shape, wildcard reduction,
  date format, quoting.
- `client.test.ts` / `sync.test.ts` against a scripted fake transport:
  first connect pins `UIDNEXT − 1`; incremental sync fetches only `> lastUid`
  (and drops the `n:*` echo of the last message); 200-message cap advances the
  bookmark partially; `UIDVALIDITY` change falls back to `SINCE`; backfill
  search; `\All` mailbox chosen, `INBOX` fallback; auth failure classified;
  password never appears in thrown errors; `EXAMINE` and `BODY.PEEK` only.
- `emailSource.test.ts`: throttle, auth pause, missing password → reconnect
  status, bookmark committed only on `commit()`.

## 5. Not in phase 2

- Background (WorkManager) sync, notification reader, statement import.
- Email parsing rules (phase 3): until then fetched alerts land in **Ignored
  messages** (no email rule matches and email has no generic fallback), where
  they can be force-parsed or turned into a rule.

## 6. Status

**Built (2026-12-10), not yet committed.** 64 suites / 703 tests pass (630
before), `tsc` clean, and `expo export --platform android` bundles to Hermes
bytecode. **The Kotlin module has not been compiled:** there is no Android
toolchain on the dev machine. It needs a native rebuild (`npx expo run:android`)
and a real sign-in on a device before it can be called done.

Other changes outside the new files:
- `expo-secure-store` added (package.json, app.json plugin with its default
  Auto Backup exclusion).
- Automation card gets an **Email alerts** row; "Need approval" text no longer
  says SMS.
- Sender allowlist screen adds an address as an EMAIL entry and shows each
  entry's channel.
- `dao/kv.ts` gains `kvDelete`.
- YES Bank's email label is `YES Bank (RCS)` to match its SMS label (D15).

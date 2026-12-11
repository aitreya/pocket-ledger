# Email ingestion: Phase 1, pipeline generalization and dedup

> Detailed plan for phase 1 of
> [`multi-source-ingestion.md`](./multi-source-ingestion.md) §7. JS only, no
> native code. Template IDs (H1, S3, I1u, …) refer to
> [`email-templates.md`](./email-templates.md).
>
> **Goal:** when phase 2 starts handing email messages to `processBatch`, they
> are filtered, parsed and deduplicated against SMS correctly, with SMS
> behaviour unchanged. Everything here is covered by Jest.
>
> **Status (2026-12-10): built and committed (`2d1b91b`).** 60 suites / 628 tests
> pass (457 before), `tsc` clean. ESLint isn't configured in the repo, so lint
> wasn't run.

---

## 1. Design decisions

| # | Decision | Why |
|---|---|---|
| D1 | **Channel** is derived from the source id (`sms-on-open` → SMS, `email-imap` → EMAIL, `android-notification` → NOTIFICATION) and stored on `raw_messages`. | Filters, rules and dedup windows all depend on it; querying needs it as a column. |
| D2 | **Email bodies are stored as text,** converted from HTML at the source edge by `htmlToText`. The subject is a separate column. | The raw HTML is 20–60 KB per mail and nothing downstream can use it. Review cards, rule-from-example and the rule tester all work on text unchanged. |
| D3 | **Email has its own negative list,** not the SMS one. | SMS negatives such as "do not share" and "will expire" also appear in bank email footers and would reject real alerts. |
| D4 | **Email sender patterns match the whole address.** `alerts@hdfcbank.bank.in` is compared to the full sender, globs (`*@yes.bank.in`) allowed. | SMS patterns are substring matches. For email that would let `alerts@hdfcbank.bank.in.evil.example` through. |
| D5 | **Rules carry a channel** (`SMS` / `EMAIL` / `NOTIFICATION` / `ANY`). Existing rules become `SMS`. | A broad SMS sender glob must never run its regex on an email, and vice versa. |
| D6 | **No generic fallback for EMAIL.** An email no rule matches gets no amount and goes to `IGNORED`. Force-parse still tries the fallback. | Alert senders mostly send non-transactions (catalog finding 3). |
| D7 | **Masked VPAs are not UPI IDs.** `******1234@upi` and `XXXX1234@ybl` give `upiId = null`. | Otherwise learning keys routes on a fragment many people share. |
| D8 | **12-hour times with no AM/PM** (ICICI) are resolved against the message's received time: take the AM or PM reading that is not after it and is closest to it. | ICICI prints "09:49:49" for 21:49. |
| D9 | **A new `DUPLICATE` status** plus `duplicate_of`. Needs a table rebuild (SQLite can't alter a CHECK), done with foreign keys switched off so `transactions.raw_message_id` links survive. | Keeps duplicates out of the review queue, the Ignored list and re-process. |
| D10 | **Same-channel merging without a reference** (decided 2026-12-10). Two **emails** never merge: only the paying bank emails, once per payment, and only bank alert addresses are allowlisted (UPI apps and merchants don't send per-payment alerts there). Two **SMS** merge only from *different* senders within 90 s (bank SMS + UPI-app SMS); a second identical SMS from the same sender is a second payment. A shared ref/UTR/transaction id merges on any channel. | Keeps two identical ₹20 payments 10 minutes apart as two, while still folding the bank + UPI-app SMS pair when the app's SMS has no ref. |
| D11 | **Duplicates only fill gaps.** A duplicate of a committed transaction fills its empty `ref`, account and note; a duplicate of a pending message fills empty parsed fields. Nothing the user set is overwritten. | Plan §5.3. |

## 2. Schema v8

One migration, idempotent per column, run with `PRAGMA foreign_keys = OFF`
(the runner gains a per-step `foreignKeysOff` flag; it switches keys back on and
runs `PRAGMA foreign_key_check` afterwards).

- `raw_messages` **rebuilt** (create `raw_messages_v8` → copy → drop → rename →
  re-create indexes):
  - `channel TEXT NOT NULL DEFAULT 'SMS'` (`SMS`/`EMAIL`/`NOTIFICATION`)
  - `subject TEXT`
  - `duplicate_of TEXT REFERENCES raw_messages(id) ON DELETE SET NULL`
  - status CHECK gains `DUPLICATE`
  - new index `idx_raw_dup ON raw_messages(duplicate_of)`
- `sender_allowlist.channel TEXT NOT NULL DEFAULT 'SMS'`
- `parsing_rules.channel TEXT NOT NULL DEFAULT 'SMS'`
- `transactions.ref TEXT` + partial index `idx_tx_ref … WHERE ref IS NOT NULL`

Backups are SQLite snapshots, and restore runs `migrate`, so old backups pick
the columns up with no backup-code change.

## 3. Work items

### 3.1 Types and channel (`src/types`, `src/ingestion/channel.ts`)
- `IngestionSourceId` += `"email-imap"`; `Channel`, `RuleChannel` types;
  `RawMessageStatus` += `"DUPLICATE"`.
- `RawMessage` += `channel`, `subject`, `duplicateOf`. `IncomingMessage` +=
  optional `subject`. `SenderAllowEntry` and `ParsingRule` += `channel`.
- `channelOfSource(source)`.

### 3.2 HTML → text (`src/ingestion/email/htmlToText.ts`)
Forgiving tokenizer per catalog §3: drop head/style/script/comments, block tags
and cells → newlines, decode entities, strip zero-width characters, collapse
spaces, trim lines, drop empty lines. `emailBodyText({ html, text })` prefers
`text/plain`. `normalizeForMatching` also strips zero-width characters, so a
ZWNJ inside "₹1,‌000" can't break an amount.

### 3.3 Prefilter (`src/ingestion/prefilter.ts`)
`prefilter(msg, entries)` with `msg = { sender, body, subject, channel }`:
allowlist entries of the message's channel only; anchored matching for email
(D4); `EMAIL_NEGATIVE` over subject + body (D3):
- OTP generation: `is the otp`, `is your otp`, `otp is`, `one-time password`
- HDFC: login PIN, fingerprint login, terms & conditions notice
- slice: statements, CIBIL, interest-rate update, autopay reminder, S5
  repayment, S6 atom transfer
- ICICI: `has been declined`, usage control, I3 payment received (body and the
  2024 subject variant)

### 3.4 Parser (`parser.ts`, `ruleEngine.ts`, `rules/normalize.ts`)
- `parseMessage(sender, body, rules, { channel, receivedAt, allowFallback })`:
  rules filtered by channel (D5), fallback only for SMS/NOTIFICATION or when
  forced (D6). Old call shape still works (defaults to SMS).
- `CompiledRule.channel`; `RuleSpec.channel` optional.
- `extractUpiId` skips masked VPAs (D7).
- `tryDateDetailed` reports the matched format; `extract` resolves AM/PM for
  `h`-without-`a` formats (D8).

### 3.5 Dedup (`src/ingestion/matchExisting.ts`, `src/dao/dedup.ts`)
- Pure `decideMatch(subject, txCandidates, msgCandidates)`:
  1. **Ref:** same normalized ref (≥ 6 chars), amount and type, within 3 days →
     match. A committed transaction wins over a pending message.
  2. **Fuzzy:** same amount and type; time within 90 s (SMS/NOTIFICATION only)
     or 30 min (either side EMAIL); last4 equal or one side missing; refs not
     conflicting; UPI IDs not conflicting; not already covered: no email yet for an email, no SMS from the same sender for an SMS (D10).
  3. One candidate → match. Several → prefer equal last4, then equal payee
     (UPI ID or `merchantNorm`). Still several → **ambiguous**.
- DB glue `findMatchFor(subject)` loads AUTO transactions and PENDING messages
  in the window (or by ref), with the channel + sender of every message already
  linked to each.
- Times: `resolveOccurredAt(parsed.occurredAt, receivedAt)` on both sides.

### 3.6 Queue (`src/ingestion/queue.ts`)
`processBatch` per message: hash dedup → prefilter → parse → **email with no
amount → IGNORED** → match → stage:

| Match | What happens |
|---|---|
| Committed transaction | Insert as `DUPLICATE` with `transaction_id`; fill the transaction's empty `ref` / account / note. |
| Pending message | Insert as `DUPLICATE` with `duplicate_of`; merge empty parsed fields into the primary, re-categorize it, and auto-commit it if it has now become complete and approval is off. |
| Ambiguous | Stage `PENDING`; never auto-commit. |
| None | Stage `PENDING`; auto-commit as today. |

`reparseStored` runs the same steps on stored rows (so a newly added SMS rule
can't resurrect a payment the email already recorded). `forceParse` skips
matching and allows the fallback.

### 3.7 Commit paths
- `createTransaction` meta gains `ref`; auto-commit and the review confirm pass
  `parsed.ref`.
- `autoCommitParsed` drops `findRecentDuplicate` (the matcher already ran) and
  that function is removed.
- `markCommitted` also stamps the primary's duplicates with the transaction id.

### 3.8 Rule editor
Channel selector (SMS / Email / Any) in the rule editor. The rule-from-example
draft takes the example's channel. `listAllowlist` / `addAllowEntry` carry a
channel (default SMS); the allowlist screen UI waits for the phase 2 Sources
screen.

## 4. Tests

| File | Covers |
|---|---|
| `email/__tests__/htmlToText.test.ts` | All 26 fixtures: no tags/CSS left, slice rows on separate lines, I2/H7 spaces collapsed, no zero-width chars, Hindi kept, key sentences present. |
| `__tests__/emailPrefilter.test.ts` | Every positive fixture passes with an email allowlist; every `N-*` plus S5/S6/I3 is rejected; spoofed domains rejected; SMS entries don't admit email and vice versa; SMS negatives unchanged. |
| `rules/__tests__/emailParser.test.ts` | Channel filtering of rules; no fallback for email; fallback kept for SMS and forced parse. |
| `__tests__/upi.test.ts` (extend) | Masked VPAs → null; real VPAs unchanged; `help@slice.bank.in` ignored. |
| `rules/__tests__/dateResolve.test.ts` | ICICI AM/PM against real Date headers (01:02→13:02, 09:49→21:49, 06:17→18:17, morning stays AM); Y1 `pm`; every catalog §4 format parses. |
| `__tests__/matchExisting.test.ts` | Ref match; SMS↔email inside/outside 30 min; SMS↔notification 90 s; last4/ref/UPI conflicts; two emails never merge without a ref (incl. a second email for an already-merged payment); bank SMS + UPI-app SMS merge within 90 s; same-sender SMS stay apart; same-channel ref match merges; ambiguous; preference order. |
| `db/__tests__/migrations.test.ts` | Runs the real `migrate()` v0→v8 and v7→v8 on Node's built-in SQLite: rows and `transactions.raw_message_id` links survive the rebuild, `DUPLICATE` accepted, defaults are `SMS`. Fails if the keys-off flag is removed. |
| `__tests__/pipeline.test.ts` | `processBatch` / `reprocessStored` end to end through the real DAOs on in-memory SQLite: email staging, no-rule email ignored, SMS↔email both orders, merge that completes and auto-commits a pending SMS, gap-filling a committed transaction (one shared account), two identical email-only payments kept apart, ambiguous stays pending, duplicates linked on commit, re-process doesn't resurrect a recorded payment. |
| `lib/__tests__/account.test.ts` (extend) | Email entries' labels put SMS and email on one account; whole-address matching; domain fallback. |
| `__tests__/ruleFromExample.test.ts` (extend) | An email sample gives its exact address and the EMAIL channel. |

`db/__tests__/nodeSqlite.ts` is the shared test helper: Node's built-in SQLite
behind the expo-sqlite methods the DAOs use.

## 5. Out of scope (later phases)

- The IMAP source, email allowlist seeds (with labels matching the SMS ones so
  `deriveBank` puts SMS and email on the same account), Sources screen: phase 2.
- The 17 email rules and their fixture tests: phase 3.
- "Also seen via Email" and "possible duplicate" badges on the review card,
  channel icon on transactions, channel filter on the Ignored screen: UI
  follow-up once email is live.

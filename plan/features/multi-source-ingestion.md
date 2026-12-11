# Multi-Source Ingestion — Email + Notifications (post-SMS)

> Status: **proposal**. Replans ingestion now that SMS no longer covers every
> transaction. Builds on `ingestion-architecture.md`; the source-agnostic
> pipeline (`src/ingestion/queue.ts`) stays, but it needs new sources, a channel
> concept, and real cross-channel dedup.

---

## 0. Scope decision (2026-12-10)

**Email only for now.** The banks in use are slice (bank + credit card), Bank of
Baroda, HDFC (bank + credit card), ICICI (Amazon Pay credit card) and YES BANK
(credit card). All of them send transaction emails (BoB only partially, see
§0.1), so the first release adds the **IMAP email source** (§4.2) and the
pipeline work it needs (§5). The notification reader (§4.1) stays designed but
**deferred**. Bring it back if a bank turns out to skip email for some
transaction types.

What this changes from the original plan:

- Phase 2 (notifications) is dropped from this release. Email becomes phase 2.
- Dedup (§5.3) only needs the **SMS ↔ email** pair. Banks still send SMS for
  amounts over ₹500, so those transactions arrive twice. All three banks' SMS
  carry a UPI ref, so ref-matching handles most of these; the fuzzy fallback
  only uses the ±30 min email window.
- Rule work is limited to the email formats in
  [`email-templates.md`](./email-templates.md) (20 rules across 5 issuers). SMS seed rules already exist for these banks (`seedParsingRules.ts`,
  `seedBobBank.ts`, …).

---

### 0.1 Email formats and what they change

The full catalog of senders, templates (H1–H8, S1–S6, B1–B2, I1–I3, Y1),
negatives, date formats and ref coverage is in
**[`email-templates.md`](./email-templates.md)**. That file is the source of
truth for the email rules and their test fixtures.

Summary: 5 issuers, all sending from `.bank.in` domains, **17 email rules**
(20 templates, of which the 3 transfer templates are ignored).
ICICI's own notice says SMS for transactions ≤ ₹500 stops on **7 Jan 2027**.

Findings that change the design:

1. **HTML → text in JS, keeping row structure.** Most mails are HTML-only,
   and slice's label/value rows have to survive as separate lines (catalog §3).
   Doing it in JS lets Jest run the exact device path on fixtures.
2. **Masked VPAs (HDFC H5/H6).** `******1234@upi` must never become a UPI ID.
   Today's `extractUpiId` would pull out `1234@upi` and learning would key
   routes on a fragment shared by many people. Detect masking → `upiId = null`,
   and use the name in parentheses as the payee.
3. **Alert senders mostly send non-transaction mail** (statements, OTPs,
   CIBIL, declined alerts with an amount in them). For the **EMAIL channel,
   skip the generic fallback**: a message no email rule matches goes to
   `IGNORED` (visible in Ignored messages, can be force-parsed or turned into a
   rule from the example) instead of a noisy review card. Add the catalog's
   negatives to the prefilter, including ICICI's `has been declined`.
4. **Transfers would double-count:** card bill payments (S5, I3), moves from a
   slice atom into savings (S6), own-account transfers (B1, or HDFC H5 to the
   user's own slice VPA). **Decision (2026-12-10): don't record transfers.**
   S5, S6 and I3 get no rule. They go on the email negative list, end up
   IGNORED, and keep their fixtures as negative tests. No rule `kind` column is
   needed. B1 and H5 can't be told apart from paying someone else, so they stay
   ordinary DEBIT rules, and the user dismisses or deletes the odd
   own-account one.
5. **Per-rule date formats,** including `'at'` literals, full month names (I2)
   and 12-hour `hh:mm:ss a` (Y1). ICICI (I1/I1u) prints a 12-hour time with
   **no AM/PM**, so pick AM or PM using the email's `Date` header. Add
   `tryDate` tests for each (catalog §4).
6. **Dedup refs:** present in H5/H6, S1–S4, B1/B2 and I1u (RRN inside
   `Info:`). Missing in the card templates (H1–H4, I1, Y1), which all have full
   timestamps, so fuzzy matching can use a tight window (catalog §5).
7. **BoB coverage gap:** BoB emails only bob World transfers, not UPI/card
   spends. Small BoB UPI payments will reach neither SMS nor email. **Accepted
   (2026-12-10):** BoB is rarely used for small UPI payments, so no
   notification reader is planned for it.
8. **Backfill needs old sender domains too,** e.g. ICICI's
   `credit_cards@icicibank.com` until about Mar 2026. The email allowlist keeps
   both.
9. **Privacy:** raw `.eml` files and fetched bodies contain real names,
   counterparties and account numbers. Committed fixtures must be sanitized,
   and the raw `.eml` files stay out of git.

## 1. Why

Revised RBI transaction-alert directions (June 2026) drop the mandatory SMS for
transactions ≤ ₹500 and let banks use other channels: email, push/in-app
notifications, RCS and WhatsApp. HDFC stops SMS for UPI ≤ ₹500 from
**1 Jan 2027**; email alerts continue for all UPI transactions. Other banks are
following the same rules.

Small UPI payments are most of what this app logs, so if it stays SMS-only it
quietly stops capturing most transactions.

## 2. Where transaction signals will come from

| Channel | Who sends | Covers small txns? | Latency | Needs from user |
|---|---|---|---|---|
| SMS (existing) | Bank | Only > ₹500 now | Seconds | READ_SMS |
| **Email** | Bank | **Yes (all UPI)** | Seconds–minutes | Mailbox access |
| **Notifications** | Bank app, UPI app (GPay/PhonePe/Paytm/CRED), Gmail app, Messages (RCS), WhatsApp | Usually | Instant | Notification access |
| Statement (PDF/CSV) | Bank | Yes (everything) | Monthly | Manual import |

No single channel is complete. The plan is to **ingest from several, then dedup
across them** so each real transaction appears once.

## 3. Options considered for email

| Option | Verdict |
|---|---|
| **IMAP + app password, on-device** (Kotlin IMAP client) | **Chosen.** Personal Gmail with 2-Step Verification still supports app passwords. No Google verification, no backend, works with Yahoo/Zoho/custom domains too. Only bank senders are fetched (server-side `SEARCH FROM`). |
| Gmail API + OAuth (`gmail.readonly`) | Deferred. A restricted scope: production needs Google verification + a CASA security assessment. In "Testing" mode refresh tokens expire every 7 days, so you'd sign in again weekly. Revisit if the app is ever distributed. |
| Forward bank mail to a server and parse there | Rejected. Breaks the on-device, no-backend model. |
| Account Aggregator (RBI AA framework) | Rejected. Requires being a regulated FIU. |
| Read the Gmail app's notifications | Included for free via the notification source (§4.1). Only the subject + snippet, but bank alerts are short, so it's often enough. |

Caveats: Google Workspace admins can disable app passwords, and Outlook.com
requires OAuth for IMAP. Those accounts would need the OAuth path later.

## 4. New sources

### 4.1 `android-notification` — NotificationListenerService (deferred, see §0)

Gets the most coverage for the effort: no credentials, instant, and one listener
covers bank apps, UPI apps, Gmail (email alerts), Google Messages (RCS) and
WhatsApp alerts.

- **Native:** a Kotlin `NotificationListenerService` in a new local module
  (`modules/expo-notification-reader`). It needs a config plugin to declare the
  service with `BIND_NOTIFICATION_LISTENER_SERVICE` in the manifest. Read the
  v56 Expo Modules / config-plugin docs before writing it.
- **Privacy filter in native code:** only notifications from **allowlisted
  package names** are kept; everything else is dropped without being stored.
- **Buffering:** the service runs even when JS isn't running, so it appends to a
  small native store (its own SQLite table or file). For each notification it
  keeps `package`, `title`, `text`, `bigText`, `subText` and `postTime`, plus a
  key so updated/re-posted notifications can be recognized.
- **JS source:** `fetch()` reads the buffer and `commit()` deletes drained rows
  up to the max id. This is the same bookmark-after-success contract as
  `smsOnOpen`.
- **Mapping:**
  - `sender` = `package` + `|` + `title`. For Gmail the title is the sender's
    display name, e.g. "HDFC Bank InstaAlerts".
  - `body` = `title`, `text` and `bigText` joined, de-duplicated.
- **Permission UX:** deep-link to `Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS`
  and show a status row (granted / not granted).
- **Known gaps:** a notification posted while access is revoked is lost. Gmail
  only notifies for "high priority" mail if the user set that. Snippets can cut
  off long emails. The email source (§4.2) covers these gaps.

### 4.2 `email-imap` — on-device IMAP sync

The complete, authoritative backstop. It sees full email bodies, can backfill,
and catches mail that arrived while the phone was off.

- **Native:** Kotlin module using Jakarta/Angus Mail (IMAP over TLS) and Jsoup
  (HTML → text).
  - `testConnection(host, user, pass)`
  - `fetchSince({ uidValidity, lastUid, sinceDate, fromList })` returns
    `{ uid, from, subject, date, text }[]`.
- **Credentials:** `expo-secure-store` (Android Keystore). Never in SQLite,
  never in backups.
- **Folder:** Gmail's `[Gmail]/All Mail`, so filters and labels can't hide
  alerts. Other providers use `INBOX`.
- **Server-side filter:** `SEARCH SINCE <date> (OR FROM a FROM b …)`, built from
  the email-channel allowlist. Non-bank mail is never downloaded.
- **Bookmark:** `UIDVALIDITY` + last UID per folder in `app_kv`
  (`ingestion:imap:<account>:…`). A `UIDVALIDITY` change falls back to a
  date-based search. Committed only after `processBatch` succeeds.
- **Body:** prefer the `text/plain` part. Otherwise convert HTML to text: drop
  `<style>`/`<script>`, collapse whitespace, decode entities. Store
  `subject + "\n" + text`, cut to about 4 KB after removing common footers
  (disclaimers, "This is a system-generated mail").
- **When it runs:** on foreground, alongside SMS. Optional WorkManager periodic
  sync is a later phase (§7, phase 5).
- **Connect flow:** provider preset (Gmail / Yahoo / Other), address, app
  password with a "how to create one" link, test, then backfill (none / 7 / 30
  days).

### 4.3 Statement import (later)

Reuse `csvImport` for bank CSV/XLS statements, matched against existing
transactions with the same dedup (§5.3), as a monthly "find what we missed"
reconciliation. PDF parsing is out of scope for now.

## 5. Pipeline changes

### 5.1 Channel as a first-class concept

- `IngestionSourceId` += `"email-imap"`. `"android-notification"` already exists.
- Add `channel: "SMS" | "EMAIL" | "NOTIFICATION"` (derived from the source) to
  `IncomingMessage` and `raw_messages`.
- `raw_messages` gets:
  - `channel`
  - `subject` (nullable)
  - `duplicate_of` (nullable FK → `raw_messages.id`)
  - status `DUPLICATE`

  SQLite can't alter a CHECK constraint, so the migration rebuilds the table:
  create new → copy → drop → rename, inside one transaction.

### 5.2 Allowlist + rules become channel-aware

- `sender_allowlist.channel` (`SMS` / `EMAIL` / `NOTIFICATION`, default `SMS` for
  existing rows). Seeds per bank:
  - email: sender addresses/domains, e.g. `alerts@hdfcbank.net`
  - notification: package names for bank apps, UPI apps, Gmail, Messages,
    WhatsApp

  Gmail notifications are matched on package **and** title (sender display
  name).
- `parsing_rules.channel` (`SMS` / `EMAIL` / `NOTIFICATION` / `ANY`; existing
  seeds → `SMS`). A broad sender glob like `*SBI*` then can't accidentally run
  SMS regexes on an SBI email.
- New seed rules per bank for email formats, one per template in
  [`email-templates.md`](./email-templates.md), each tested on a sanitized
  fixture, like the current `rules/__tests__`.
- `ruleFromExample` and the live tester work unchanged on pasted email text.
  Add an "email" sender-pattern hint in the editor.
- Prefilter gets channel-specific negatives:
  - email: the per-issuer negatives in
    [`email-templates.md`](./email-templates.md) (OTP, statements, CIBIL,
    declined, login/PIN notices, rate updates), plus offers and "update your
    KYC"
  - notification: ongoing/progress notifications, "payment processing",
    reminders, "request from …" (collect requests are not payments)

### 5.3 Cross-channel dedup (the hard part)

The same payment can now arrive as up to four messages: UPI-app notification
(instant), bank-app notification, SMS (if > ₹500), email (minutes later).
Today's dedup can't handle that:

- The message hash only catches the identical message.
- `findRecentDuplicate` (`src/dao/transactions.ts:303`) uses ±90 s and
  `account_last4 IS ?`. A UPI-app notification has no last4, so it never
  matches the bank's message.

New `src/ingestion/matchExisting.ts`, run in `processBatch` **after parse and
before staging**:

1. **Reference match:** the UPI RRN / ref (usually 12 digits) appears in bank SMS,
   bank email and often UPI-app notifications. An equal `ref` means certain
   duplicate.
2. **Fuzzy match** when no ref, or refs absent on one side:
   - same `amount` and `type`
   - time within a channel-pair window: ±3 min SMS↔notification; ±30 min when
     email is involved. Use the parsed body date/time when present, else
     `receivedAt`.
   - `last4` compatible: equal, or either side null
   - payee compatible when both known: same UPI ID, or same `merchantNorm`
3. **Result:**
   - **Matches a committed transaction:** mark `DUPLICATE`, set `transaction_id`,
     and **enrich** the transaction's empty fields (account, `upi_id`, merchant
     label). It never overwrites user edits.
   - **Matches a PENDING message:** mark `DUPLICATE` with `duplicate_of` →
     primary, and merge the newer parsed fields into the primary. The review
     card then shows one card with "Also seen via Email · Notification".
   - **Ambiguous** (several candidates): stage as PENDING with a "possible
     duplicate" flag shown on the card.

Supporting changes:

- Add `transactions.ref` (+ index) so step 1 works against committed rows.
- Auto-commit (`autoCommitParsed`) uses the same matcher instead of
  `findRecentDuplicate`.
- **Arrival order:** whichever message arrives first becomes the primary. A later,
  richer message (usually email) only fills gaps. If an email arrives after the
  user already confirmed from a notification, it silently enriches that row.

All of this is pure logic and fully Jest-testable. Write a fixture table of
(notification, SMS, email) triples per bank.

### 5.4 Smaller adjustments

- **Timestamps:** email `Date` can lag the transaction. Prefer the parsed body
  date+time. Add time-aware date formats (`dd-MM-yy HH:mm:ss`, etc.) to the
  email rules.
- **`SourceMark` / `TxRow`:** show the channel icon. The transaction detail
  screen lists every linked raw message (primary + duplicates).
- **Ignored messages screen:** filter by channel.
- **Backup/restore:** include the new columns. Exclude IMAP credentials. After a
  restore, prompt to reconnect email.

## 6. Settings UI

Replace the single automation toggle with an **Automation → Sources** screen:

- **SMS:** toggle and permission status (as today).
- **Notifications:** toggle, access status with "Open settings", and the list of
  watched apps (editable allowlist).
- **Email:** Connect / Disconnect, account address, last sync time, "Sync now",
  backfill.

"Need approval" and the review popup stay as they are. They're source-agnostic.

## 7. Phases

0. **Collect real email samples. Done (2026-12-10).** Catalogued in
   [`email-templates.md`](./email-templates.md). Sanitized fixtures, one per
   template ID plus 5 negatives, are in
   `src/ingestion/rules/__tests__/fixtures/email/` (catalog §7). The Gmail
   connector is no longer needed.
1. **Pipeline generalization + dedup (JS only). Built and committed
   (2026-12-10).** Detailed plan and test list:
   [`email-phase1.md`](./email-phase1.md). Channel columns + migration,
   channel-aware allowlist/rules/prefilter, `matchExisting` (SMS ↔ email),
   `transactions.ref`, HTML → text, masked-VPA handling, email negatives
   (including the transfer templates S5/S6/I3), no generic fallback for email,
   tests. No native code. SMS stays on, so SMS ↔ email dedup is required.
2. **Email (IMAP) source. Built (2026-12-10), needs a device build to verify.**
   Detailed plan: [`email-phase2.md`](./email-phase2.md). Gmail app password
   (2-Step Verification is on). Native IMAP module, SecureStore credentials,
   connect flow, UID bookmarking, backfill, email sender seeds (catalog §1),
   Sources screen.
3. **Email rules. Built (2026-12-10)**, see catalog §6. The 17 recorded templates in the catalog (HDFC H1–H8,
   slice S1–S4, BoB B1–B2, ICICI I1/I1u + I2, YES Y1), one test file per
   issuer, run against the phase 0 fixtures, plus the catalog's negatives
   (now including S5, S6, I3).
4. **Optional.** WorkManager background email sync; statement import for
   monthly reconciliation. The notification reader (§4.1) stays deferred:
   with BoB rarely used for small UPI payments, nothing needs it.

Phases 1–3 are needed before 1 Jan 2027 (HDFC) / 7 Jan 2027 (ICICI).

## 8. Open questions

- ~~Which banks?~~ Answered: slice (bank + CC), BoB, HDFC (bank + CC), a few
  others.
All answered on 2026-12-10:

- ~~Which banks?~~ slice (bank + CC), BoB, HDFC (bank + CC), ICICI CC, YES CC.
- ~~Which mailbox?~~ One personal Gmail receives every bank's alerts, BoB
  included. 2-Step Verification is on, so sign-in is by **Gmail app password**
  over IMAP (no Google OAuth).
- ~~Keep SMS?~~ **Keep both** SMS and email. SMS ↔ email dedup is required.
- ~~BoB small UPI?~~ **Rarely or never.** The coverage gap is accepted and no
  notification reader is planned.
- ~~Transfers?~~ **Don't record them.** S5, S6 and I3 are ignored. B1 and H5
  stay as normal debits (§0.1 finding 4).

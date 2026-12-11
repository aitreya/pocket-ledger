# Bank Email Templates — Catalog

> Reference for the email ingestion work in
> [`multi-source-ingestion.md`](./multi-source-ingestion.md). Lists every
> transaction-alert email format seen in the user's mailbox, the senders, and
> the look-alike emails that must **not** become transactions. Each template ID
> (H1, S3, I2, …) maps to one email parsing rule plus one fixture-based test.
>
> Source: the three `.eml` files in `plan/extras/email samples/` and a read-only
> survey of the Gmail mailbox (back to 2024 for ICICI, about 12 months for the
> others), done on 2026-12-10.
>
> **Privacy:** placeholders stand in for real values. `<AMT>` amount, `<L4>`
> last 4 digits, `<REF>` reference, `<PAYEE>` merchant/person. No real names,
> card numbers or references belong in this file or in committed fixtures.

---

## 1. Senders

| Issuer | Transaction sender(s) | Same sender also sends (reject) | Other senders (never allowlist) |
|---|---|---|---|
| HDFC (savings, debit card, credit card) | `alerts@hdfcbank.bank.in` | OTP mails, app login/PIN/fingerprint notices, an "Account update" notice with no transaction | `emailstatementscards@`, `information@`, `information@mailers.`, `tradequalityunit@`, `creditcardopsmaintenance@` (all `hdfcbank.bank.in`), `feedback@hdfcbank.net` |
| slice (savings + credit card) | `noreply@slice.bank.in` | Statements, CIBIL report, interest-rate updates, autopay reminders | — |
| Bank of Baroda | `no-reply@bankofbaroda.bank.in` (**with** hyphen) | Interest certificate / TDS report | `noreply@bankofbaroda.bank.in` (**no** hyphen) is marketing only; `noreply@bankofbaroda.com` |
| ICICI (credit cards) | `credit_cards@icici.bank.in` (current); `credit_cards@icicibank.com` (until about Mar 2026, needed for backfill) | Statements, declined-transaction alerts, card usage-control notices, card approvals | `cards@icici.bank.in` (standing-instruction registrations), `services@custcomm.icici.bank.in`, `services@customer.icici.bank.in`, `services@custcomm.icicibank.com`, `care@icici.bank.in`, `customercare@icicibank.com` |
| YES BANK (credit card) | `alerts@yes.bank.in` | — | `information@`, `estatement@`, `customercommunication@custcom.` (all `yes.bank.in`) |

All issuers now send from the RBI-mandated `.bank.in` domains. Display names:
"HDFC Bank InstaAlerts" (sometimes just "alerts"), "slice", "Bank Of Baroda",
"YES BANK Alerts". ICICI has no display name.

---

## 2. Templates

Shapes are given **after HTML → text** (see §3). Date/time formats are date-fns
patterns for the rule's `dateFormats`.

### 2.1 HDFC: `alerts@hdfcbank.bank.in`

| ID | Kind | Type | Shape | Ref | Date/time |
|---|---|---|---|---|---|
| H1 | Credit card spend (current, since about Nov 2026) | DEBIT | "We would like to inform you that Rs. `<AMT>` has been debited from your HDFC Bank Credit Card ending `<L4>` towards `<PAYEE>` on 06 Dec, 2026 at 21:52:40 ." | — | `dd MMM, yyyy 'at' HH:mm:ss` |
| H2 | Credit card spend (older, until about Jul 2026) | DEBIT | "Thank you for using your HDFC Bank Credit Card ending in `<L4>`.You made a transaction of Rs. `<AMT>` at `<PAYEE>` on 06-07-2026 17:49:48. Authorization code: …" | auth code (not a UPI ref) | `dd-MM-yyyy HH:mm:ss` |
| H3 | Card spend without OTP/PIN | DEBIT | "Thank you for using your HDFC Bank Card XX`<L4>` for Rs. `<AMT>` at `<PAYEE>` on 10-06-2026 09:11:32. Authorization code: …" | auth code | `dd-MM-yyyy HH:mm:ss` |
| H4 | Debit card spend | DEBIT | "Rs.`<AMT>` is debited from your HDFC Bank Debit Card ending `<L4>` at `<PAYEE>` on 12 Jun, 2026 at 12:44:53." | — | `dd MMM, yyyy 'at' HH:mm:ss` |
| H5 | UPI debit | DEBIT | "Rs.`<AMT>` is debited from your account ending `<L4>` towards VPA `******1234@upi` (`<PAYEE>`) on 16-11-26. UPI transaction reference no.: `<REF>`." | UPI ref (12 digits) | `dd-MM-yy` |
| H6 | UPI credit | CREDIT | "Rs.`<AMT>` has been successfully credited to your HDFC Bank account ending in `<L4>`. Transaction Details: a. Date: 07-12-26 b. Sender: `<PAYEE>` (VPA: `********abcd@okhdfcbank`) c. UPI Reference No.: `<REF>`" | UPI ref | `dd-MM-yy` |
| H7 | Mandate / NACH debit (e.g. SIP), **minimal HTML** (one `<p>` with `<br/>`) | DEBIT | "Rs.`<AMT>`␣␣has been debited from HDFC Bank Account Number XXXXXXXXXX`<L4>` towards `<PAYEE>`␣␣with UMRN `<UMRN>`␣␣on 03-Dec-2026." (␣␣ = two spaces in the original) | UMRN (per mandate, **not** per transaction, so don't use for dedup) | `dd-MMM-yyyy` |
| H8 | Other account credit (e.g. cash deposit machine) | CREDIT | "Your account XX`<L4>` is credited with INR `<AMT>` on 10/12/26 at 17:12:50 at `<LOCATION>` via Cash Deposit Machine. Your available balance is INR …" | — | `dd/MM/yy 'at' HH:mm:ss` |

Subjects (useful for diagnostics, not matching): "A payment was made using
your Credit Card" (H1), "We noticed a transaction on your Credit Card" (H2), "A
charge just happened on your Credit Card without OTP" (H3), "Rs.`<AMT>` debited
via Debit Card \*\*`<L4>`" (H4), "❗ You have done a UPI txn. Check details!"
(H5), "View: Account update for your HDFC Bank A/c" (H6, H8), "Account update
for your HDFC Bank A / c" (H7).

Notes:
- **H5/H6 VPAs are masked** (`******1234@upi`). Never treat a masked VPA as a
  UPI ID. Use the name in parentheses as the payee.
- H1's sentence ends with " ." (space before the full stop).
- H7 has no layout shell: a bare `<p>` with `<br/>` and a stray trailing
  `</br>`. The rest share one HTML shell with the text in one table cell.

**Negatives (same sender):**
- "`<OTP>` is the OTP for the transaction of INR 0.00 at `<MERCHANT>` initiated
  using your HDFC Bank Card ending `<L4>`. This OTP is valid for …"
- "Successfully Set-up 4-Digit Login PIN on your MobileBanking App"
- "Fingerprint Login Enabled/Disabled for the MobileBanking app"
- "View: Account update for your HDFC Bank A/c" with the body "You have
  successfully read secure usage tips and accepted the terms & conditions…".
  Same subject as H6/H8 but no amount.

### 2.2 slice: `noreply@slice.bank.in`

HTML with a one-line summary followed by **label/value rows** (each label and
value on its own line after HTML → text).

| ID | Kind | Type | Shape | Ref | Date |
|---|---|---|---|---|---|
| S1 | Credit card spend (UPI) | DEBIT | "₹`<AMT>` spent on your slice credit card xx`<L4>` via UPI." + rows `Transaction date` / `<date>`, `To` / `<PAYEE>`, `RRN` / `<REF>` | RRN | `dd-MMM-yy` |
| S2 | Savings debit (UPI) | DEBIT | "₹`<AMT>` debited from your slice account xx`<L4>` via UPI." + same rows as S1 | RRN | `dd-MMM-yy` |
| S3 | Savings credit (UPI) | CREDIT | "You have received ₹`<AMT>` via UPI in your slice bank account xx`<L4>`. Avl. Bal. ₹…" + rows `Transaction date`, **`From`**, `RRN` | RRN | `dd-MMM-yy` |
| S4 | Savings credit (other rails) | CREDIT | "You have received ₹`<AMT>` in your slice bank a/c xx`<L4>`. Aval. Bal. Rs. …!" + rows **`Transaction Date`**, **`Sender Name`**, **`Ref No.`** | Ref No. | `dd-MMM-yy` |
| S5 | Credit card bill repayment | **IGNORE** (transfer, not recorded) | "We've received your repayment of ₹`<AMT>` for the slice credit card. The amount has been successfully credited to your card account." | — | none (use the email date) |
| S6 | Money moved from a slice **atom** (savings pot) into the savings account | **IGNORE** (transfer, not recorded) | "You've successfully transferred ₹`<AMT>` from your `<ATOM NAME>` atom to your slice xx`<L4>` savings account. Your `<ATOM NAME>` atom new balance is ₹…" | — | none |

Subjects: "₹`<AMT>` spent on your credit card" (S1), "₹`<AMT>` debited from your
slice account" (S2), "Received ₹`<AMT>` in your slice account" (S3), "Received
₹`<AMT>`" (S4), "Payment received for your slice credit card" (S5),
"₹`<AMT>` has been transferred from `<…>`" (S6).

Notes:
- The amount uses `₹` with no "Rs". The balance sentences also contain `₹`/`Rs.`
  amounts, so anchor the amount on the verb ("spent", "debited", "received").
- The S6 subject has a zero-width non-joiner inside the number (e.g. "₹1,‌000").
  Strip `‌`/`​` during normalization.
- Every S1–S4 body contains the support address `help@slice.bank.in`. It isn't
  a VPA, but `extractUpiId` must not pick it up (it ends in `.in`, which the
  existing `(?!\.[a-z])` guard already rejects).

**Negatives (same sender):** "Your `<Month>` slice bank statement is here",
"Your slice credit card statement for `<Month>` is ready", "`<Name>` your CIBIL
score & report are here", "[UPDATE] Your savings interest rate is now 6% p.a."
(the body mentions the repo rate and percentages), "Your slice credit card
autopay is scheduled for tomorrow".

### 2.3 Bank of Baroda: `no-reply@bankofbaroda.bank.in`

Bilingual: a Hindi paragraph followed by an English paragraph. Anchor rules on
the English sentence. NFKD normalization leaves the Devanagari alone.

| ID | Kind | Type | Shape | Ref | Date |
|---|---|---|---|---|---|
| B1 | bob World intra-bank transfer | DEBIT | "Rs. `<AMT>` debited from A/c no. XXXXXXXXXX`<L4>` on 02/12/2026 via bob World and transferred to self-linked/third party within bank A/c no. XXXXXXXXXX`<L4b>` with transaction Id `<REF>` - Bank of Baroda." | transaction Id | `dd/MM/yyyy` |
| B2 | bob World NEFT | DEBIT | "NEFT of Rs. `<AMT>` to `<PAYEE>` is accepted via bob World on 04/11/2026 with UTR no. `<UTR>` - Bank of Baroda." | UTR | `dd/MM/yyyy`, `dd-MM-yyyy` |

Subject for both: "bob World - Transaction Alert".

> **Coverage gap.** No BoB email for UPI payments, debit-card spends or
> incoming credits was found in 6 months. BoB appears to email only transfers
> started in the bob World app. Small BoB UPI payments will get neither SMS
> (≤ ₹500) nor email. See the open question in the main plan.

The wording "self-linked/third party" is a fixed phrase that appears on every
B1, so it can't tell a self-transfer from a third-party one. Treat B1 as DEBIT;
the user dismisses the odd own-account one (transfers aren't recorded, see the
main plan §0.1 finding 4).

### 2.4 ICICI: `credit_cards@icici.bank.in` / `credit_cards@icicibank.com`

The user holds more than one ICICI card: an Amazon Pay (Visa) card used for
most spends, and a RuPay card that is used for UPI. All share one template.

| ID | Kind | Type | Shape | Ref | Date/time |
|---|---|---|---|---|---|
| I1 | Credit card spend (card) | DEBIT | "Your ICICI Bank Credit Card XX`<L4>` has been used for a transaction of INR `<AMT>` on Nov 26, 2026 at 01:02:04. Info: `<PAYEE>`. The Available Credit Limit on your card is INR …" | — | `MMM dd, yyyy 'at' hh:mm:ss` (**12-hour, no AM/PM**, see notes) |
| I1u | Credit card spend via **UPI** (RuPay card) | DEBIT | Same sentence, but the payee field is `Info: UPI-<REF>-<PAYEE truncated to ~8 chars>.` e.g. `Info: UPI-<12 digits>-Coffee H.` | **RRN inside `Info:`** | same as I1 |
| I2 | Reversal / refund | CREDIT | "We wish to inform you that the reversal of INR `<AMT>` has been done on your ICICI Bank Credit Card XX`<L4>` on June 04, 2026." | — | `MMMM dd, yyyy` |
| I3 | Card bill payment received | **IGNORE** (transfer, not recorded) | "We have received payment of INR `<AMT>` on your ICICI Bank Credit Card account `<FIRST4>` XXXX XXXX `<L4>` on 02-Dec-2026." | — | `dd-MMM-yyyy` |

Subjects: "Transaction alert for your ICICI Bank Credit Card" (I1, I1u **and the
declined negative**), "Reversal processed on your ICICI Bank Credit Card
XX`<L4>`" (I2), "Payment received on your ICICI Bank Credit Card." (I3; an
older 2024 variant was "Payment of INR `<AMT>` received on your ICICI Bank
Credit Card XX`<L4>`").

Notes:
- **The time is on a 12-hour clock with no AM/PM.** An email sent at 13:02 IST
  says "01:02:04"; one sent at 21:50 IST says "09:49:49"; the declined alert
  sent at 18:18 IST says "06:17:52". Resolve it by trying both AM and PM and
  taking the one that is not after the email's `Date` header and is closest to
  it. Never parse it as 24-hour, or evening spends land 12 hours early.
- The `Info:` payee ends at the first ". The Available Credit Limit". Payees
  can contain `*` (`ABC*Some Store`) and run-together names
  (`ExampleRetailPvtL`), and are cut to about 25 characters.
- I1u is one rule with I1: make `UPI-(?<ref>\d{12})-` optional in front of the
  merchant group. The truncated payee (e.g. "Coffee H", "JOHN DO") is all there is,
  so merchant routes for ICICI UPI spends will key on truncated names.
- I3 shows the card number as `<FIRST4> XXXX XXXX <L4>`. Capture the **last**
  group as `last4`.
- The "Available Credit Limit" sentence is sometimes badly formatted
  (`INR 2,58117.18`). Never capture amounts from it.
- The template is unchanged from 2024 to Dec 2026, across both sender
  domains.

**Negatives (same sender, same subject as I1):** "As the transaction amount
exceeds the per transaction limit set for contactless transactions, your
transaction of INR `<AMT>` using your ICICI Bank Credit Card XX`<L4>`, has been
declined…". It contains an amount and a card number, so it must be rejected
explicitly (`has been declined`). Others: "Status of your ICICI Bank Credit
Card - Usage Control", statements, "ICICI Bank Credit Cards- EMI on Card …"
(2024), card approval/application mails.

### 2.5 YES BANK: `alerts@yes.bank.in`

| ID | Kind | Type | Shape | Ref | Date/time |
|---|---|---|---|---|---|
| Y1 | Credit card spend | DEBIT | "INR `<AMT>` has been spent on your YES BANK Credit Card ending with `<L4>` at `<PAYEE>` on 09-12-2026 at 09:33:46 pm. Avl Bal INR …" | — | `dd-MM-yyyy 'at' hh:mm:ss a` (**12-hour** with am/pm) |

Subject: "YES BANK - Transaction Alert". The payee for UPI-on-card payments
looks like `UPI_EXAMPLE`. Strip a leading `UPI_` before routing.

---

## 3. HTML → text requirements

What the parser needs, derived from the templates above:

- Prefer a `text/plain` part when one exists. None of the surveyed alerts has
  one, so in practice everything goes through the HTML path.
- Tolerate broken HTML, so use a forgiving tokenizer, not a strict parser.
  Seen in the fixtures: no `<body>` open tag (I3), a stray `)` between rows
  (I1u), an unmatched `</p>` (I1), `href=""…""` (Y1), a trailing `</br>` after
  `</html>` (H7), and a tracking `<img>` after `</html>` (HDFC).
- Collapse runs of spaces inside lines: I2 has "on June␣␣␣␣␣␣04, 2026" and H7
  has double spaces mid-sentence.
- Drop `<head>`, `<style>`, `<script>`. Turn `<br>`, `</p>`, `</div>`, `</tr>`,
  `</li>`, `</h1-6>` into newlines and `</td>`/`</th>` into a newline. slice's
  label/value rows must end up on separate lines so a rule can anchor on
  `To\s*\n(?<merchant>[^\n]+)`.
- Decode entities (`&#39;`, `&amp;`, `&nbsp;`), strip zero-width characters
  (`​`, `‌`, `﻿`), collapse runs of spaces and tabs, trim each
  line, drop empty lines.
- Then apply the existing `normalizeForMatching` (NFKD).
- Do this **in JS** so Jest can run the exact device path on stored fixtures.

## 4. Date/time formats needed

| Format | Used by |
|---|---|
| `dd MMM, yyyy 'at' HH:mm:ss` | H1, H4 |
| `dd-MM-yyyy HH:mm:ss` | H2, H3 |
| `dd-MM-yy` | H5, H6 |
| `dd-MMM-yyyy` | H7 |
| `dd/MM/yy 'at' HH:mm:ss` | H8 |
| `dd-MMM-yy` | S1–S4 |
| `dd/MM/yyyy`, `dd-MM-yyyy` | B1, B2 |
| `MMM dd, yyyy 'at' hh:mm:ss` (12-hour, no marker; resolve AM/PM against the email date) | I1, I1u |
| `MMMM dd, yyyy` | I2 |
| `dd-MM-yyyy 'at' hh:mm:ss a` | Y1 |

Date-only formats fall back to the email's `Date` header for the time of day
(existing `resolveOccurredAt`).

## 5. Reference availability (for dedup)

| Has a per-transaction ref | No ref (fuzzy match on amount + type + last4 + time) |
|---|---|
| H5, H6 (UPI ref), S1–S4 (RRN / Ref No.), B1 (txn Id), B2 (UTR), I1u (RRN in `Info:`) | H1–H4, H7, H8, I1, I2, Y1 |

Every no-ref template except H7 and I2 carries a full timestamp, so fuzzy
matching can use a tight window.

## 6. Rule inventory

| Issuer | Rules | IDs |
|---|---|---|
| HDFC | 8 | H1–H8 |
| slice | 4 | S1–S4 |
| BoB | 2 | B1, B2 |
| ICICI | 2 | I1 (+ I1u variant), I2 |
| YES | 1 | Y1 |
| **Total** | **17** | |

Plus negatives (end up IGNORED): the transfer templates S5, S6 and I3 (the
user chose not to record transfers), HDFC OTP/PIN/fingerprint/T&C notices,
slice statements/CIBIL/rate/autopay, ICICI declined/usage-control.

**Built (2026-12-10)** in `src/db/seedEmailRules.ts`, seeded when email is
connected or synced (flag `seed:emailRules:v1`). Tests: one file per issuer
(`hdfcEmail`, `sliceEmail`, `bobEmail`, `iciciEmail`, `yesEmail` under
`src/ingestion/rules/__tests__/`) checking the matched rule and every parsed
field, plus `emailRules.test.ts` (every rule hit by a fixture, no negative
matches any rule, never runs on SMS, whole-address sender gate).

| Template | Rule id | Merchant |
|---|---|---|
| H1 | `email-hdfc-cc-spend-v1` | payee after "towards" |
| H2 | `email-hdfc-cc-spend-old-v1` | payee after "at" |
| H3 | `email-hdfc-card-no-otp-v1` | payee after "at" |
| H4 | `email-hdfc-debit-card-v1` | payee after "at" |
| H5 | `email-hdfc-upi-debit-v1` | name in parentheses (VPA masked) |
| H6 | `email-hdfc-upi-credit-v1` | "Sender:" name |
| H7 | `email-hdfc-mandate-debit-v1` | payee after "towards" (UMRN not used as ref) |
| H8 | `email-hdfc-account-credit-v1` | "via …" channel, else `HDFC ACCOUNT CREDIT` |
| S1 | `email-slice-cc-spend-v1` | "To" row |
| S2 | `email-slice-upi-debit-v1` | "To" row |
| S3 | `email-slice-upi-credit-v1` | "From" row |
| S4 | `email-slice-credit-v1` | "Sender Name" row |
| B1 | `email-bob-world-transfer-v1` | `BOB WORLD TRANSFER` |
| B2 | `email-bob-world-neft-v1` | NEFT payee |
| I1, I1u | `email-icici-cc-spend-v1` | "Info:" payee (after `UPI-<RRN>-` for I1u) |
| I2 | `email-icici-cc-reversal-v1` | `ICICI CARD REVERSAL` |
| Y1 | `email-yes-cc-spend-v1` | payee after "at", `UPI_` dropped |

Email rules' sender patterns match the **whole** address (like the email
allowlist), so `alerts@hdfcbank.bank.in.evil.example` fails the rule gate too.

## 7. Fixtures

Sanitized copies of real emails live in
`src/ingestion/rules/__tests__/fixtures/email/`, one per template ID plus the
key negatives (`N-*.eml`). Each is a minimal `.eml` (headers + `text/html`
body) with an `X-Fixture-Template` header naming its ID.

- **Kept from the real email:** HTML structure and tags, wording, spacing
  quirks, broken markup, ZWNJs, Hindi text, sender, subject wording, and
  timestamps (the ICICI 12-hour cases depend on them).
- **Replaced:** every name, card/account last-4, ref/RRN/UTR/UMRN, amount,
  balance, limit, location, merchant, OTP and auth code; the recipient is
  `user@example.com`; tracking links and images point to `example.invalid`.
  Fake last-4s: HDFC CC 1111, HDFC a/c 2222, HDFC debit 3333, slice a/c 4444,
  slice CC 5151, BoB 5555/6666, ICICI 7777/8888/9999, YES 1212.
- **Reconstructed, not copied:** the help lines after H4's transaction
  sentence, and the layout of `N-hdfc-otp.eml` (only its text was retrieved).
  Their transaction-relevant sentences are verbatim apart from the fake values.

Raw `.eml` files with real data stay out of git (`plan/extras/email samples/`).

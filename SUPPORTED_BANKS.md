# Supported banks

Pocket Ledger reads transaction alerts from two places:

- **SMS.** Rules for 50+ Indian banks, cards, wallets and payment apps.
- **Email.** Rules for five banks so far, listed below. Email matters more from January 2027, when banks stop sending SMS alerts for small UPI payments.

Any message the app can't read lands in **Settings → Sources & rules → Ignored messages**. You can also build a rule for it yourself from **Parsing rules**. To get a format supported for everyone, [request it](#request-a-bank-or-email-format).

## Email alerts

The app reads only the sender addresses below. Other emails from the same bank (statements, OTPs, offers, notices) are ignored.

| Bank | Sender | Read as transactions | Skipped on purpose |
|---|---|---|---|
| HDFC Bank | `alerts@hdfcbank.bank.in` | Credit card spend (current and older layouts); card spend without OTP; debit card spend; UPI debit; UPI credit; mandate/NACH debit (e.g. SIP); other account credits (e.g. cash deposit) | OTPs; login and app-security notices; "Account update" notices with no transaction |
| slice | `noreply@slice.bank.in` | Credit card spend (UPI); savings debit (UPI); savings credit (UPI); savings credit (other rails) | Card bill repayments and moves from an atom (savings pot), because they're transfers between your own accounts; statements; rate updates |
| Bank of Baroda | `no-reply@bankofbaroda.bank.in` | bob World transfer within the bank; bob World NEFT | Interest certificates. BoB doesn't email UPI or card payments at all |
| ICICI Bank (credit cards) | `credit_cards@icici.bank.in`, `credit_cards@icicibank.com` | Card spend; card spend via UPI (RuPay); reversal/refund | Bill payments received (a transfer); declined transactions; statements |
| YES BANK (credit cards) | `alerts@yes.bank.in` | Card spend | — |

Format-by-format details, with example wording for each one, are in [`plan/features/email-templates.md`](plan/features/email-templates.md).

## SMS alerts

Airtel Payments Bank · AU Small Finance Bank · Axis Bank · Bandhan Bank · Bank of Baroda · Bank of India · Canara Bank · Cashfree · Central Bank of India · City Union Bank · CRED · Dhanlaxmi Bank · Equitas Small Finance Bank · Federal Bank · HDFC Bank · HDFC Mutual Fund · ICICI Bank · IDBI Bank · IDFC FIRST Bank · India Post · India Post Payments Bank · Indian Bank · Indian Overseas Bank · IndusInd Bank · J&K Bank · Jana Small Finance Bank · Jio Payments Bank · JioPay · Jupiter · Juspay · Karnataka Bank · Kerala Bank · Kerala Gramin Bank · Kotak Mahindra Bank · LazyPay · Navi Mutual Fund · NSDL Payments Bank · OneCard · Punjab & Sind Bank · Punjab National Bank · Saraswat Bank · slice · South Indian Bank · State Bank of India · UCO Bank · Union Bank of India · Utkarsh Small Finance Bank · YES BANK

Support varies by bank: most cover UPI and card debits and credits, and some also cover ATM, NEFT/IMPS and mandates. The rules are in `src/db/seed*.ts`.

## Request a bank or email format

Open an issue with the **[Bank or message format request](../../issues/new?template=bank-support.yml)** template. One issue per bank is fine; include one sample for each kind of message (spend, credit, refund, …).

**For an email, attach the email file (`.eml`).**

1. **Save the email.**
   - Gmail on the web: open the email → **⋮** (top right) → **Download message**.
   - Outlook on the web: open the email → **⋯** → **Save as**.

   Either way you get a `.eml` file.
2. **Remove your personal details.** Open the file in a text editor and replace your name, email address, account or card numbers (even the last 4 digits), amounts, balances, reference numbers and payee names. Use obvious fakes like `XX1234`, `500.00` and `John Doe`, and keep the wording, layout and HTML exactly as they are. That layout is what a rule has to match.

   Some emails store the body in an encoded block (a long run of random-looking letters, marked `Content-Transfer-Encoding: base64`). Don't try to edit that by hand. Instead, copy the email as it appears on screen, replace the details, and paste it into the issue together with the sender address and subject.
3. **Attach it.** GitHub doesn't accept `.eml` attachments, so rename the file to `.txt` or put it in a `.zip`, then drag it into the issue.

**For an SMS,** paste the message text with the same details replaced, and include the sender ID (e.g. `AX-HDFCBK`).

> **Issues are public.** Never post an unedited bank email or SMS. Never share OTP emails or statements. They're not needed.

Each request becomes a parsing rule plus a test built from your (anonymised) sample, so the format keeps working in later versions.

import { normalizeForMatching } from "./rules/normalize";
import type { Channel, SenderAllowEntry } from "@/types";

/**
 * Hard negatives — reject even when an amount is present. Note: legit "without
 * OTP/PIN" card transactions must NOT be caught here, so we target OTP
 * *generation* phrasing ("OTP is", "do not share") rather than the bare word.
 */
const NEGATIVE =
  /\botp is\b|is your otp|do not share|one[- ]time password|verification code|\be-?mandate\b|will expire|voucher code|congratulations/i;

/**
 * Email negatives, checked against subject + body. Separate from the SMS list
 * because bank email footers routinely say things like "never share your OTP"
 * or "do not reply", which must not sink real alerts. Each line is a mail an
 * alert sender also sends (email-templates.md "Negatives"), including the
 * transfer templates the user chose not to record (S5, S6, I3).
 */
const EMAIL_NEGATIVE = new RegExp(
  [
    // OTP generation (HDFC: "123456 is the OTP for the transaction of INR 0.00…")
    String.raw`\bis (?:the|your) otp\b`,
    String.raw`\botp is\b`,
    String.raw`one[- ]time password`,
    String.raw`verification code`,
    // HDFC app/security notices
    String.raw`login pin`,
    String.raw`fingerprint login`,
    String.raw`accepted the terms`,
    // slice: statements, CIBIL, rate updates, autopay reminders
    String.raw`statement (?:is here|for [a-z]+(?: \d{4})? is (?:here|ready))`,
    String.raw`\bcibil\b`,
    String.raw`interest rate (?:is now|has (?:also )?(?:increased|decreased|changed))`,
    String.raw`autopay is scheduled`,
    // Transfers, not recorded: slice card repayment (S5), atom → savings (S6)
    String.raw`received your repayment`,
    String.raw`from your .{1,60}? atom to your`,
    // ICICI: declined alerts carry an amount; usage control; bill payment (I3)
    String.raw`has been declined`,
    String.raw`usage control`,
    String.raw`received payment of (?:inr|rs\.?|₹)`,
    String.raw`payment (?:of (?:inr|rs\.?|₹) ?[\d,.]+ )?received on your icici bank credit card`,
  ].join("|"),
  "i"
);

/** A message must carry at least one money signal. */
const MONEY =
  /\b(rs\.?|inr|₹|debited|credited|spent|sent|received|withdrawn|payment|txn)\b/i;

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Converts an allowlist pattern to a case-insensitive regex. SMS patterns
 * (`*HDFCBK`) match anywhere in the sender header. Email patterns
 * (`alerts@hdfcbank.bank.in`, `*@yes.bank.in`) must match the whole address,
 * or `alerts@hdfcbank.bank.in.evil.example` would pass.
 */
function patternToRegex(pattern: string, channel: Channel): RegExp {
  const src = pattern.trim().split("*").map(escapeRegex).join(".*");
  return new RegExp(channel === "EMAIL" ? `^${src}$` : src, "i");
}

const entryChannel = (e: SenderAllowEntry): Channel => e.channel ?? "SMS";

export function senderAllowed(
  sender: string,
  entries: SenderAllowEntry[],
  channel: Channel = "SMS"
): boolean {
  const s = channel === "EMAIL" ? sender.trim() : sender;
  return entries.some(
    (e) =>
      e.enabled &&
      entryChannel(e) === channel &&
      patternToRegex(e.pattern, channel).test(s)
  );
}

export interface PrefilterInput {
  sender: string;
  body: string;
  subject?: string | null;
  channel?: Channel;
}

/**
 * Returns true if the message should proceed to parsing. Rejects negatives
 * (OTP/promo for SMS; the email list for email), senders not on the
 * allowlist for the message's channel, and texts with no money signal.
 */
export function prefilterMessage(
  msg: PrefilterInput,
  entries: SenderAllowEntry[]
): boolean {
  const channel = msg.channel ?? "SMS";
  const normBody = normalizeForMatching(msg.body);
  if (channel === "EMAIL") {
    const subject = normalizeForMatching(msg.subject ?? "");
    if (EMAIL_NEGATIVE.test(`${subject}\n${normBody}`)) return false;
  } else if (NEGATIVE.test(normBody)) {
    return false;
  }
  if (!senderAllowed(msg.sender, entries, channel)) return false;
  if (!MONEY.test(normBody)) return false;
  return true;
}

/** SMS shorthand for `prefilterMessage`. */
export function prefilter(
  sender: string,
  body: string,
  entries: SenderAllowEntry[]
): boolean {
  return prefilterMessage({ sender, body, channel: "SMS" }, entries);
}

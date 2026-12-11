import type { Channel, ParsedMessage, TxType } from "@/types";

/**
 * Cross-channel dedup. The same payment can now arrive as a bank SMS (over
 * ₹500) and a bank email (minutes later). Before a parsed message is staged,
 * it is compared with recent AUTO transactions and PENDING messages; a match
 * makes it a DUPLICATE instead of a second ledger row.
 *
 * Rules:
 *  - **Same reference** (UPI RRN, UTR, transaction id) + amount + type → the
 *    same payment, whatever the channel or sender.
 *  - **Without a reference:**
 *    - SMS ↔ email merge within 30 min.
 *    - Two emails never merge: only the paying bank emails, once per payment.
 *    - Two SMS merge only from *different* senders within 90 s (the bank's SMS
 *      plus a UPI app's SMS). A second identical SMS from the same sender is a
 *      second payment.
 *
 * Pure: the DB layer (`dao/matchCandidates`) loads the candidates, this
 * decides. See plan/features/email-phase1.md §3.5.
 */

/** A ref this short is too likely to collide to count as proof. */
const MIN_REF_LENGTH = 6;
/** Same ref + amount + type within this window is the same payment. */
export const REF_WINDOW_MS = 3 * 24 * 60 * 60 * 1000;
/** SMS ↔ SMS / notification: they arrive within seconds of the payment. */
export const FAST_WINDOW_MS = 90 * 1000;
/** Emails can trail the payment by many minutes. */
export const EMAIL_WINDOW_MS = 30 * 60 * 1000;
/** The widest window any check uses (what the DB layer must load). */
export const MAX_WINDOW_MS = REF_WINDOW_MS;

/** A message already attached to a candidate. */
export interface SeenMessage {
  channel: Channel;
  sender: string;
}

export interface MatchSubject {
  channel: Channel;
  sender: string;
  amount: number;
  type: TxType;
  /** Best payment time: the parsed body time, else when it arrived. */
  time: number;
  last4: string | null;
  ref: string | null;
  upiId: string | null;
  merchantNorm: string | null;
}

export interface MatchCandidate {
  kind: "tx" | "msg";
  id: string;
  amount: number;
  type: TxType;
  time: number;
  /** Channel of the message the candidate's time came from. */
  channel: Channel;
  last4: string | null;
  ref: string | null;
  upiId: string | null;
  merchantNorm: string | null;
  /** Every message already linked to the candidate (its primary included). */
  seen: SeenMessage[];
}

export type MatchDecision =
  | { kind: "none" }
  | { kind: "tx" | "msg"; id: string; by: "ref" | "fuzzy" }
  | { kind: "ambiguous"; ids: string[] };

/** "UPI Ref: 1234-5678" and "12345678" compare equal; short refs don't count. */
export function normalizeRef(ref: string | null | undefined): string | null {
  if (!ref) return null;
  const n = ref.toUpperCase().replace(/[^A-Z0-9]/g, "");
  return n.length >= MIN_REF_LENGTH ? n : null;
}

export function windowFor(a: Channel, b: Channel): number {
  return a === "EMAIL" || b === "EMAIL" ? EMAIL_WINDOW_MS : FAST_WINDOW_MS;
}

const sameAmount = (a: number, b: number) => Math.abs(a - b) < 0.005;
const bothSet = <T>(a: T | null, b: T | null): boolean => a != null && b != null;

function sameRefs(s: MatchSubject, c: MatchCandidate): boolean {
  const a = normalizeRef(s.ref);
  return a != null && a === normalizeRef(c.ref);
}

/** Two different refs mean two different payments. */
function refsConflict(s: MatchSubject, c: MatchCandidate): boolean {
  const a = normalizeRef(s.ref);
  const b = normalizeRef(c.ref);
  return a != null && b != null && a !== b;
}

function payeeMatches(s: MatchSubject, c: MatchCandidate): boolean {
  if (bothSet(s.upiId, c.upiId)) return s.upiId === c.upiId;
  if (bothSet(s.merchantNorm, c.merchantNorm)) return s.merchantNorm === c.merchantNorm;
  return false;
}

/**
 * Identity of a sender. SMS headers vary by route ("VM-HDFCBK",
 * "JM-HDFCBK-S"), so the route prefix and the trailing type letter are
 * dropped. Email addresses compare case-insensitively.
 */
export function senderKey(channel: Channel, sender: string): string {
  const s = sender.trim().toUpperCase();
  if (channel !== "SMS") return `${channel}:${s}`;
  return `SMS:${s.replace(/^[A-Z0-9]{2}-/, "").replace(/-[A-Z]$/, "")}`;
}

/**
 * Whether the candidate already has the message the subject would be. An
 * email: any email (one email per payment). An SMS/notification: one from the
 * same sender (the bank and a UPI app may both text about one payment).
 */
function alreadyCovered(s: MatchSubject, c: MatchCandidate): boolean {
  if (s.channel === "EMAIL") return c.seen.some((m) => m.channel === "EMAIL");
  const key = senderKey(s.channel, s.sender);
  return c.seen.some((m) => senderKey(m.channel, m.sender) === key);
}

function fuzzyEligible(s: MatchSubject, c: MatchCandidate): boolean {
  if (!sameAmount(s.amount, c.amount) || s.type !== c.type) return false;
  if (Math.abs(s.time - c.time) > windowFor(s.channel, c.channel)) return false;
  // Different accounts are different payments; a missing last4 is unknown.
  if (bothSet(s.last4, c.last4) && s.last4 !== c.last4) return false;
  if (refsConflict(s, c)) return false;
  // Masked/aggregator VPAs are already null, so two real VPAs differing is real.
  if (bothSet(s.upiId, c.upiId) && s.upiId !== c.upiId) return false;
  // A second identical email, or a second identical SMS from the same sender,
  // is a second payment (two ₹20 teas, 10 min apart), never merged on looks.
  if (alreadyCovered(s, c)) return false;
  return true;
}

const byCloseness = (s: MatchSubject) => (a: MatchCandidate, b: MatchCandidate) =>
  Math.abs(a.time - s.time) - Math.abs(b.time - s.time);

export function decideMatch(
  subject: MatchSubject,
  candidates: MatchCandidate[]
): MatchDecision {
  // 1. Same reference → certain, even across days. A committed transaction
  //    wins over a pending message.
  const refHits = candidates
    .filter(
      (c) =>
        sameRefs(subject, c) &&
        sameAmount(subject.amount, c.amount) &&
        subject.type === c.type &&
        Math.abs(subject.time - c.time) <= REF_WINDOW_MS
    )
    .sort((a, b) =>
      a.kind === b.kind ? byCloseness(subject)(a, b) : a.kind === "tx" ? -1 : 1
    );
  if (refHits.length) {
    return { kind: refHits[0].kind, id: refHits[0].id, by: "ref" };
  }

  // 2. Fuzzy: amount + type + time window + compatible account/ref/payee.
  const fuzzy = candidates.filter((c) => fuzzyEligible(subject, c));
  if (fuzzy.length === 0) return { kind: "none" };
  if (fuzzy.length === 1) return { kind: fuzzy[0].kind, id: fuzzy[0].id, by: "fuzzy" };

  // 3. Several: prefer a confirmed same account, then the same payee.
  const score = (c: MatchCandidate) =>
    (bothSet(subject.last4, c.last4) ? 2 : 0) + (payeeMatches(subject, c) ? 1 : 0);
  const best = Math.max(...fuzzy.map(score));
  const top = fuzzy.filter((c) => score(c) === best);
  if (top.length === 1) return { kind: top[0].kind, id: top[0].id, by: "fuzzy" };
  return { kind: "ambiguous", ids: top.sort(byCloseness(subject)).map((c) => c.id) };
}

/**
 * Merges a duplicate's parsed fields into the primary's, filling only what the
 * primary lacks (an SMS with no payee picks up the email's). Amount and type
 * are equal by construction. A UPI ID travels with its class, a merchant with
 * its routing key. Returns null when nothing changed.
 */
export function fillParsedGaps(
  primary: ParsedMessage,
  extra: ParsedMessage
): ParsedMessage | null {
  const out: ParsedMessage = { ...primary };
  let changed = false;
  if (!out.merchant && extra.merchant) {
    out.merchant = extra.merchant;
    out.merchantNorm = extra.merchantNorm;
    changed = true;
  }
  if (!out.upiId && extra.upiId) {
    out.upiId = extra.upiId;
    out.upiClass = extra.upiClass;
    changed = true;
  }
  for (const key of ["accountLast4", "ref", "occurredAt"] as const) {
    if (out[key] == null && extra[key] != null) {
      (out as unknown as Record<string, unknown>)[key] = extra[key];
      changed = true;
    }
  }
  return changed ? out : null;
}

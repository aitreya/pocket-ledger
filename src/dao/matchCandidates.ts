import { getDb } from "@/db/client";
import { channelOfSource } from "@/ingestion/channel";
import {
  MAX_WINDOW_MS,
  normalizeRef,
  type MatchCandidate,
  type MatchSubject,
  type SeenMessage,
} from "@/ingestion/matchExisting";
import { resolveOccurredAt } from "@/lib/date";
import type { Channel, IngestionSourceId, ParsedMessage, TxType } from "@/types";

/**
 * Loads what `decideMatch` compares a new message with: AUTO transactions and
 * PENDING messages of the same type and amount within the widest window, each
 * with the channel + sender of every message already attached to it.
 */

/** Slack for a pending message whose parsed time differs from its arrival. */
const ARRIVAL_SLACK_MS = 24 * 60 * 60 * 1000;

function parseJson(raw: string | null): ParsedMessage | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as ParsedMessage;
  } catch {
    return null;
  }
}

const sameAmount = (a: number | null | undefined, b: number) =>
  a != null && Math.abs(a - b) < 0.005;

function placeholders(n: number): string {
  return new Array(n).fill("?").join(", ");
}

interface TxRow {
  id: string;
  amount: number;
  type: TxType;
  timestamp: number;
  account_last4: string | null;
  ref: string | null;
  primary_source: IngestionSourceId | null;
  primary_channel: Channel | null;
  primary_parsed: string | null;
}

interface PendingRow {
  id: string;
  source: IngestionSourceId;
  channel: Channel | null;
  sender: string;
  received_at: number;
  parsed_json: string | null;
}

interface LinkRow {
  owner: string;
  source: IngestionSourceId;
  channel: Channel | null;
  sender: string;
}

const linkSeen = (r: LinkRow): SeenMessage => ({
  channel: r.channel ?? channelOfSource(r.source),
  sender: r.sender,
});

export async function loadMatchCandidates(
  subject: MatchSubject,
  excludeMessageId: string
): Promise<MatchCandidate[]> {
  const db = await getDb();
  const from = subject.time - MAX_WINDOW_MS;
  const to = subject.time + MAX_WINDOW_MS;
  const ref = normalizeRef(subject.ref);

  // --- Committed (AUTO) transactions ---------------------------------------
  const txRows = await db.getAllAsync<TxRow>(
    `SELECT t.id, t.amount, t.type, t.timestamp, t.account_last4, t.ref,
            rm.source AS primary_source, rm.channel AS primary_channel,
            rm.parsed_json AS primary_parsed
       FROM transactions t
       LEFT JOIN raw_messages rm ON rm.id = t.raw_message_id
      WHERE t.source = 'AUTO' AND t.type = ? AND ABS(t.amount - ?) < 0.005
        AND (t.timestamp BETWEEN ? AND ? OR (? IS NOT NULL AND t.ref = ?))`,
    [subject.type, subject.amount, from, to, ref, ref]
  );

  const txSeen = new Map<string, SeenMessage[]>();
  if (txRows.length) {
    const links = await db.getAllAsync<LinkRow>(
      `SELECT transaction_id AS owner, source, channel, sender FROM raw_messages
        WHERE transaction_id IN (${placeholders(txRows.length)})`,
      txRows.map((r) => r.id)
    );
    for (const l of links) {
      const list = txSeen.get(l.owner) ?? [];
      list.push(linkSeen(l));
      txSeen.set(l.owner, list);
    }
  }

  const txs: MatchCandidate[] = txRows.map((r) => {
    const p = parseJson(r.primary_parsed);
    return {
      kind: "tx",
      id: r.id,
      amount: r.amount,
      type: r.type,
      time: r.timestamp,
      channel: r.primary_channel ?? (r.primary_source ? channelOfSource(r.primary_source) : "SMS"),
      last4: r.account_last4 ?? p?.accountLast4 ?? null,
      ref: r.ref ?? p?.ref ?? null,
      upiId: p?.upiId ?? null,
      merchantNorm: p?.merchantNorm ?? null,
      seen: txSeen.get(r.id) ?? [],
    };
  });

  // --- Pending messages -----------------------------------------------------
  const pendingRows = await db.getAllAsync<PendingRow>(
    `SELECT id, source, channel, sender, received_at, parsed_json FROM raw_messages
      WHERE status = 'PENDING' AND id != ? AND received_at BETWEEN ? AND ?`,
    [excludeMessageId, from - ARRIVAL_SLACK_MS, to + ARRIVAL_SLACK_MS]
  );
  const pending = pendingRows
    .map((r) => ({ row: r, parsed: parseJson(r.parsed_json) }))
    .filter(
      ({ parsed }) =>
        parsed?.type === subject.type && sameAmount(parsed.amount, subject.amount)
    );

  const msgSeen = new Map<string, SeenMessage[]>();
  if (pending.length) {
    const dups = await db.getAllAsync<LinkRow>(
      `SELECT duplicate_of AS owner, source, channel, sender FROM raw_messages
        WHERE status = 'DUPLICATE' AND duplicate_of IN (${placeholders(pending.length)})`,
      pending.map((p) => p.row.id)
    );
    for (const d of dups) {
      const list = msgSeen.get(d.owner) ?? [];
      list.push(linkSeen(d));
      msgSeen.set(d.owner, list);
    }
  }

  const msgs: MatchCandidate[] = pending.map(({ row, parsed }) => {
    const p = parsed as ParsedMessage;
    const channel = row.channel ?? channelOfSource(row.source);
    return {
      kind: "msg",
      id: row.id,
      amount: p.amount as number,
      type: p.type as TxType,
      time: resolveOccurredAt(p.occurredAt, row.received_at),
      channel,
      last4: p.accountLast4,
      ref: p.ref,
      upiId: p.upiId,
      merchantNorm: p.merchantNorm,
      seen: [{ channel, sender: row.sender }, ...(msgSeen.get(row.id) ?? [])],
    };
  });

  return [...txs, ...msgs];
}

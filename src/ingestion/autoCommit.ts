import { resolveOrCreateAccount } from "@/dao/accounts";
import { markCommitted } from "@/dao/rawMessages";
import { listAllowlist } from "@/dao/senderAllowlist";
import { getTagNamesByIds } from "@/dao/tags";
import { createTransaction } from "@/dao/transactions";
import { deriveBank } from "@/lib/account";
import { resolveOccurredAt } from "@/lib/date";
import { prettyMerchant } from "@/lib/merchant";
import type { Channel, ParsedMessage } from "@/types";
import type { CategorizeResult } from "./categorizer";

export interface AutoCommitInput {
  id: string;
  channel: Channel;
  sender: string;
  receivedAt: number;
  confidence: number | null;
}

/** The ledger note for a parsed message: route label, then merchant. */
export function noteFor(parsed: ParsedMessage, cat: CategorizeResult): string | null {
  return (
    cat.displayName ??
    prettyMerchant(parsed.merchantNorm) ??
    parsed.merchant ??
    null
  );
}

/** Account for a message's bank (from its sender) + last4, created if new. */
export async function accountIdFor(
  channel: Channel,
  sender: string,
  last4: string | null
): Promise<string | null> {
  if (!last4) return null;
  const bank = deriveBank(sender, await listAllowlist(), channel);
  return (await resolveOrCreateAccount(bank, last4)).id;
}

/**
 * Headlessly commits an eligible parsed message as an AUTO transaction — the
 * same path the Review card's confirm takes (account attribution, category/tags
 * from the matched route), minus the UI and opt-in learning. Callers must have
 * checked `isAutoCommittable` and run the duplicate matcher first (processBatch
 * does both). Returns the new transaction id.
 */
export async function autoCommitParsed(
  msg: AutoCommitInput,
  parsed: ParsedMessage,
  cat: CategorizeResult,
  profileId: string
): Promise<string> {
  const amount = parsed.amount as number;
  const type = parsed.type as "DEBIT" | "CREDIT";
  const last4 = parsed.accountLast4 ?? null;
  const timestamp = resolveOccurredAt(parsed.occurredAt, msg.receivedAt);
  const accountId = await accountIdFor(msg.channel, msg.sender, last4);
  const tagNames = await getTagNamesByIds(cat.tagIds);

  const txId = await createTransaction(
    {
      profileId,
      categoryId: cat.categoryId,
      amount,
      type,
      timestamp,
      note: noteFor(parsed, cat),
      tagNames,
      accountId,
    },
    {
      source: "AUTO",
      rawMessageId: msg.id,
      confidence: msg.confidence,
      accountLast4: last4,
      ref: parsed.ref,
    }
  );
  await markCommitted(msg.id, txId);
  return txId;
}

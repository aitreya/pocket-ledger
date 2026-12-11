import { getMessagesSince, isSmsReaderAvailable } from "@modules/expo-sms-reader";
import { getNewInRange, resetForReprocessInRange } from "@/dao/rawMessages";
import { newId } from "@/lib/id";
import { processBatch, reparseStored } from "./queue";
import type { IncomingMessage } from "./types";

const SOURCE_ID = "sms-on-open" as const;

export interface ReprocessResult {
  /** Total messages now sitting as PENDING from this run. */
  pending: number;
  /** Brand-new messages pulled from the device inbox in the window. */
  captured: number;
}

/**
 * Re-process a [fromTs, toTs] window:
 *  1. re-parse stored messages in range (so rule/route edits take effect), then
 *  2. re-scan the device inbox for the same window to catch anything not yet
 *     captured (dedup skips messages we already have).
 * COMMITTED messages are never touched. The device re-scan is best-effort —
 * it's skipped where the SMS reader/permission isn't available.
 */
export async function reprocessRange(
  fromTs: number,
  toTs: number
): Promise<ReprocessResult> {
  // 1. Re-parse already-stored, un-committed messages in the window.
  await resetForReprocessInRange(fromTs, toTs);
  const stored = await getNewInRange(fromTs, toTs);
  let pending = await reparseStored(stored);

  // 2. Re-scan the inbox for the window. `getMessagesSince` is exclusive and has
  //    no upper bound, so read since just-before `fromTs` and clip to `toTs` here.
  let captured = 0;
  if (isSmsReaderAvailable()) {
    try {
      const native = await getMessagesSince(fromTs - 1);
      const incoming: IncomingMessage[] = native
        .filter((n) => n.date >= fromTs && n.date <= toTs)
        .map((n) => ({
          id: newId(),
          source: SOURCE_ID,
          sender: n.address ?? "unknown",
          body: n.body ?? "",
          receivedAt: n.date,
        }));
      // processBatch dedups by hash, so messages already stored (incl. the ones
      // re-parsed above) are skipped — only genuinely new ones are added.
      captured = await processBatch(incoming);
      pending += captured;
    } catch (e) {
      console.warn("[reprocess] device re-scan failed", e);
    }
  }

  return { pending, captured };
}

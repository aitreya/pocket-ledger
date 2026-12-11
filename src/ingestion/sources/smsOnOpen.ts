import { getMessagesSince, isSmsReaderAvailable } from "@modules/expo-sms-reader";
import { newId } from "@/lib/id";
import { getLastReadAt, setLastReadAt } from "../lastReadAt";
import type { IncomingMessage, MessageSource } from "../types";

const SOURCE_ID = "sms-on-open" as const;

// The read position captured during fetch(), committed only after the engine
// has processed the batch (see `commit`). Single source + the engine's run lock
// mean there's no concurrent-fetch race.
let pendingReadAt: number | null = null;

/**
 * Fast-forwards the read bookmark to now so the next foreground only sees SMS
 * that arrive *after* this point. Called when automation is enabled, so turning
 * it on never surfaces a pile of historical messages — older ones can be pulled
 * on demand via Re-process.
 */
export async function startSmsFromNow(): Promise<void> {
  await setLastReadAt(SOURCE_ID, Date.now());
}

/** Reads inbox SMS newer than the bookmark each foreground (Phase 2 entry point). */
export const smsOnOpenSource: MessageSource = {
  id: SOURCE_ID,
  platform: "android",
  async fetch(): Promise<IncomingMessage[]> {
    pendingReadAt = null;
    if (!isSmsReaderAvailable()) return [];
    const now = Date.now();
    // No bookmark yet → start from now (forward-only). Enabling automation also
    // pins the bookmark up front; this is the defensive fallback so a missing
    // bookmark never replays the whole inbox.
    const since = await getLastReadAt(SOURCE_ID, now);
    const native = await getMessagesSince(since);
    // Stage the new position; only committed once processing succeeds.
    pendingReadAt = now;
    return native.map((n) => ({
      id: newId(),
      source: SOURCE_ID,
      sender: n.address ?? "unknown",
      body: n.body ?? "",
      receivedAt: n.date || now,
    }));
  },
  async commit(): Promise<void> {
    if (pendingReadAt != null) {
      await setLastReadAt(SOURCE_ID, pendingReadAt);
      pendingReadAt = null;
    }
  },
};

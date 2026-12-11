/**
 * Stable hash of (sender, body, receivedAt) for message-level dedup. The same
 * SMS re-read on a later foreground hashes identically → the UNIQUE constraint
 * on raw_messages.hash drops the duplicate. (djb2 — fast, sync, no crypto dep.)
 */
export function computeHash(
  sender: string,
  body: string,
  receivedAt: number
): string {
  const str = `${sender}|${body}|${receivedAt}`;
  let h = 5381;
  for (let i = 0; i < str.length; i++) {
    h = ((h << 5) + h + str.charCodeAt(i)) >>> 0;
  }
  return h.toString(16);
}

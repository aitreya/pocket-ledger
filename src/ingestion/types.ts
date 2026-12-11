import type { IngestionSourceId } from "@/types";

/** Pre-staging shape a source emits, before it's hashed/stored as a RawMessage. */
export interface IncomingMessage {
  id: string;
  source: IngestionSourceId;
  sender: string;
  /** Email subject; omitted for SMS. */
  subject?: string | null;
  /** Plain text. Email sources convert HTML with `emailBodyText` before emitting. */
  body: string;
  receivedAt: number;
}

/**
 * Plug-and-play message source. Phase 2 implements `fetch` (pull on foreground);
 * Phase 4 adds `subscribe` (real-time push) sources with zero pipeline changes.
 */
export interface MessageSource {
  id: IngestionSourceId;
  platform: "android" | "ios" | "both";
  fetch?(): Promise<IncomingMessage[]>;
  /**
   * Called by the engine only after the fetched batch has been processed
   * successfully, so a pull source can advance its read bookmark safely (never
   * past a message that wasn't stored). Skipped if fetch/processing throws.
   */
  commit?(): Promise<void>;
  subscribe?(onMessage: (msg: IncomingMessage) => void): () => void;
}

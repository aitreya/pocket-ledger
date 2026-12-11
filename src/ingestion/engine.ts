import { isSourceEnabled } from "./config";
import { processBatch } from "./queue";
import type { MessageSource } from "./types";

/**
 * Registers message sources and drains the pull ones on demand (app foreground).
 * Phase 4 push sources plug in via `subscribe` with no changes here.
 */
class IngestionEngine {
  private sources: MessageSource[] = [];
  /** The in-flight drain, if any — doubles as the run lock. */
  private current: Promise<number> | null = null;

  register(source: MessageSource): void {
    if (!this.sources.some((s) => s.id === source.id)) {
      this.sources.push(source);
    }
  }

  /** Runs every enabled pull source once. Returns total new PENDING messages. */
  async runPullSources(): Promise<number> {
    if (this.current) return 0;
    this.current = this.drain();
    try {
      return await this.current;
    } finally {
      this.current = null;
    }
  }

  /** Resolves once any in-flight drain has finished (never rejects). */
  async whenIdle(): Promise<void> {
    await this.current?.catch(() => 0);
  }

  private async drain(): Promise<number> {
    let total = 0;
    for (const source of this.sources) {
      if (!source.fetch) continue;
      if (!(await isSourceEnabled(source.id))) continue;
      try {
        const msgs = await source.fetch();
        if (msgs.length) total += await processBatch(msgs);
        // Advance the bookmark only after a clean fetch + process.
        await source.commit?.();
      } catch (e) {
        console.warn(`[ingestion] source "${source.id}" failed`, e);
      }
    }
    return total;
  }
}

export const ingestionEngine = new IngestionEngine();

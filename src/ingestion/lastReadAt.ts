import { kvGet, kvSet } from "@/dao/kv";
import type { IngestionSourceId } from "@/types";

const key = (source: IngestionSourceId) => `ingestion:lastReadAt:${source}`;

export async function getLastReadAt(
  source: IngestionSourceId,
  fallback: number
): Promise<number> {
  const v = await kvGet(key(source));
  if (v == null) return fallback;
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

export async function setLastReadAt(
  source: IngestionSourceId,
  ms: number
): Promise<void> {
  await kvSet(key(source), String(ms));
}

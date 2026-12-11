import { ingestionEngine } from "@/ingestion/engine";

let active = false;

/** True while a backup or restore owns the database. Ingestion checks this. */
export function isMaintenanceActive(): boolean {
  return active;
}

/**
 * Runs `task` with exclusive use of the database: refuses to overlap another
 * backup/restore, blocks new foreground ingestion (see foreground.ts), and
 * waits for any SMS drain already in flight to finish before starting.
 */
export async function withMaintenance<T>(task: () => Promise<T>): Promise<T> {
  if (active) {
    throw new Error("A backup or restore is already running.");
  }
  active = true;
  try {
    await ingestionEngine.whenIdle();
    return await task();
  } finally {
    active = false;
  }
}

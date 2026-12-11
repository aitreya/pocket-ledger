import { Platform } from "react-native";
import { isMaintenanceActive } from "@/backup/lock";
import { useLedgerStore } from "@/store/ledgerStore";
import { useReviewStore } from "@/store/reviewStore";
import { ingestionEngine } from "./engine";

/**
 * On Android foreground: drain pull sources (gated internally by the automation
 * toggle + permission). With "Need approval" off, eligible transactions are
 * auto-committed during the drain, so refresh the ledger; then open the review screen
 * for whatever still needs manual review. No-op on iOS, and skipped while a
 * backup/restore owns the database (returning from the file picker or share
 * sheet fires this mid-operation).
 */
export async function runForegroundIngestion(): Promise<void> {
  if (Platform.OS !== "android") return;
  if (isMaintenanceActive()) return;
  await ingestionEngine.runPullSources();
  // Auto-committed rows may have landed in the ledger during the drain.
  useLedgerStore.getState().bumpRefresh();
  await useReviewStore.getState().refresh();
  if (useReviewStore.getState().pendingCount > 0) {
    useReviewStore.getState().open();
  }
}

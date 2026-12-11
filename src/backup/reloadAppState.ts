import { getDefaultProfile } from "@/dao/profiles";
import { useAutomationStore } from "@/store/automationStore";
import { useLedgerStore } from "@/store/ledgerStore";
import { useMetaStore } from "@/store/metaStore";
import { useReviewStore } from "@/store/reviewStore";

/**
 * Re-hydrates every store after the database was replaced underneath them (a
 * restore or an undo). The previously selected profile may not exist in the
 * new data, so the selection falls back to the default profile.
 */
export async function reloadAppState(): Promise<void> {
  useReviewStore.getState().close();
  await useMetaStore.getState().loadAll();
  const def = await getDefaultProfile();
  if (def) useLedgerStore.getState().setProfileId(def.id);
  await useAutomationStore.getState().load();
  await useReviewStore.getState().refresh();
  useLedgerStore.getState().bumpRefresh();
}

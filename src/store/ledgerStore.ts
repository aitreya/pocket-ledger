import { startOfMonth } from "date-fns";
import { create } from "zustand";
import { shiftMonth } from "@/lib/date";

/**
 * Shared Dashboard ↔ Ledger context: which profile and month are in view, plus
 * a `refreshKey` that screens depend on so any write can trigger a re-query
 * everywhere. SQLite stays the source of truth; this is just UI state.
 */
interface LedgerState {
  profileId: string | null;
  month: Date;
  refreshKey: number;
  setProfileId: (id: string) => void;
  setMonth: (d: Date) => void;
  stepMonth: (delta: number) => void;
  bumpRefresh: () => void;
}

export const useLedgerStore = create<LedgerState>((set) => ({
  profileId: null,
  month: startOfMonth(new Date()),
  refreshKey: 0,
  setProfileId: (id) => set({ profileId: id }),
  setMonth: (d) => set({ month: startOfMonth(d) }),
  stepMonth: (delta) => set((s) => ({ month: shiftMonth(s.month, delta) })),
  bumpRefresh: () => set((s) => ({ refreshKey: s.refreshKey + 1 })),
}));

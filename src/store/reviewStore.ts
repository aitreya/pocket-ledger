import { router } from "expo-router";
import { create } from "zustand";
import { getPendingSummary } from "@/dao/rawMessages";

/**
 * Global review state: pending count + summed amount (drive the Home banner and
 * the tab badge). The review screen itself is the `/review` route.
 */
interface ReviewState {
  pendingCount: number;
  pendingTotal: number;
  /** True while the `/review` screen is mounted (set by the screen itself). */
  screenOpen: boolean;
  setScreenOpen: (open: boolean) => void;
  refresh: () => Promise<void>;
  /** Opens the review screen unless it is already showing. */
  open: () => void;
  /** Closes the review screen if it is showing (restore, automation turned off). */
  close: () => void;
}

export const useReviewStore = create<ReviewState>((set, get) => ({
  pendingCount: 0,
  pendingTotal: 0,
  screenOpen: false,
  setScreenOpen: (screenOpen) => set({ screenOpen }),
  refresh: async () => {
    const { count, total } = await getPendingSummary();
    set({ pendingCount: count, pendingTotal: total });
  },
  open: () => {
    if (get().screenOpen) return;
    try {
      router.push("/review");
    } catch {
      // Navigator not mounted yet (cold start): the Home banner still offers it.
    }
  },
  close: () => {
    if (get().screenOpen && router.canGoBack()) router.back();
  },
}));

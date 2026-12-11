import { create } from "zustand";
import {
  isAutomationEnabled,
  isNeedApprovalEnabled,
  setAutomationEnabled,
  setNeedApprovalEnabled,
} from "@/ingestion/config";
import { getOwnName, setOwnName } from "@/ingestion/selfTransfer";

/** Reactive cache of automation settings (persisted in app_kv via config.ts). */
interface AutomationState {
  enabled: boolean;
  /** When true (default), parsed SMS go to the Review Popup before committing. */
  needApproval: boolean;
  /** The user's own name, for the "transfer between your own accounts" hint. */
  ownName: string | null;
  loaded: boolean;
  load: () => Promise<void>;
  setEnabled: (value: boolean) => Promise<void>;
  setNeedApproval: (value: boolean) => Promise<void>;
  setOwnName: (value: string | null) => Promise<void>;
}

export const useAutomationStore = create<AutomationState>((set) => ({
  enabled: false,
  needApproval: true,
  ownName: null,
  loaded: false,
  load: async () => {
    const [enabled, needApproval, ownName] = await Promise.all([
      isAutomationEnabled(),
      isNeedApprovalEnabled(),
      getOwnName(),
    ]);
    set({ enabled, needApproval, ownName, loaded: true });
  },
  setEnabled: async (value) => {
    await setAutomationEnabled(value);
    set({ enabled: value });
  },
  setNeedApproval: async (value) => {
    await setNeedApprovalEnabled(value);
    set({ needApproval: value });
  },
  setOwnName: async (value) => {
    await setOwnName(value);
    set({ ownName: await getOwnName() });
  },
}));

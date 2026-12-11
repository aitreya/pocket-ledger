import { create } from "zustand";
import { listCategories } from "@/dao/categories";
import { listProfiles } from "@/dao/profiles";
import { listTags } from "@/dao/tags";
import type { Category, Profile, Tag } from "@/types";

/**
 * Cache of the "reference" entities used by the modal pickers and Settings.
 * Loaded once at startup; individual slices are reloaded after a create/edit so
 * the pickers stay fresh without re-querying on every render.
 */
interface MetaState {
  categories: Category[];
  tags: Tag[];
  profiles: Profile[];
  loaded: boolean;
  loadAll: () => Promise<void>;
  reloadCategories: () => Promise<void>;
  reloadTags: () => Promise<void>;
  reloadProfiles: () => Promise<void>;
}

export const useMetaStore = create<MetaState>((set) => ({
  categories: [],
  tags: [],
  profiles: [],
  loaded: false,
  loadAll: async () => {
    const [categories, tags, profiles] = await Promise.all([
      listCategories(),
      listTags(),
      listProfiles(),
    ]);
    set({ categories, tags, profiles, loaded: true });
  },
  reloadCategories: async () => set({ categories: await listCategories() }),
  reloadTags: async () => set({ tags: await listTags() }),
  reloadProfiles: async () => set({ profiles: await listProfiles() }),
}));

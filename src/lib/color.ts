import { CATEGORY_PALETTE } from "./categoryPalette";

/** Returns `hex` (#RGB or #RRGGBB) as an rgba() string at the given alpha. */
export function withAlpha(hex: string, alpha: number): string {
  let h = hex.replace("#", "");
  if (h.length === 3) {
    h = h
      .split("")
      .map((c) => c + c)
      .join("");
  }
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  if ([r, g, b].some(Number.isNaN)) return hex;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/** A stable fallback color for categories with no color set (slate). */
export const FALLBACK_CATEGORY_COLOR = CATEGORY_PALETTE[CATEGORY_PALETTE.length - 1].stored;

/** Canonical (stored) hexes offered when creating/editing a category. */
export const PRESET_CATEGORY_COLORS = CATEGORY_PALETTE.map((e) => e.stored);

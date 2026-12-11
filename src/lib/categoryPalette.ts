/**
 * Curated muted category palette. Category colors are stored in SQLite as
 * hex strings; legacy values (old Material presets, arbitrary hexes) are
 * resolved to the nearest palette entry at render time. The canonical stored
 * value for an entry is its `stored` hex, which never changes, so display
 * tones can be retuned without a database migration.
 *
 * Tones are generated in OKLCH from each entry's hue: dark glyph L 0.80 C 0.14,
 * dark chip L 0.31 C 0.06, light glyph L 0.52 C 0.13, light chip L 0.945 C 0.035
 * (chroma reduced where out of sRGB gamut). Glyph-on-chip contrast is at
 * least 6.8:1 in dark mode and 4.4:1 in light mode.
 */

export interface PaletteTone {
  glyph: string;
  chip: string;
}

export interface PaletteEntry {
  key: string;
  name: string;
  /** Hex saved in SQLite for this entry. Never change it. */
  stored: string;
  light: PaletteTone;
  dark: PaletteTone;
}

export const CATEGORY_PALETTE: PaletteEntry[] = [
  { key: "rose", name: "Rose", stored: "#A95D6A", light: { glyph: "#A54358", chip: "#FEE6E9" }, dark: { glyph: "#FE9EAD", chip: "#4A222A" } },
  { key: "terracotta", name: "Terracotta", stored: "#B16D49", light: { glyph: "#A34D16", chip: "#FEE8DC" }, dark: { glyph: "#FFA475", chip: "#482613" } },
  { key: "ochre", name: "Ochre", stored: "#825F0F", light: { glyph: "#876203", chip: "#F9EBD3" }, dark: { glyph: "#EAB443", chip: "#3F2D04" } },
  { key: "olive", name: "Olive", stored: "#6D8139", light: { glyph: "#5D7301", chip: "#E9F1D7" }, dark: { glyph: "#AFCC5F", chip: "#2B350F" } },
  { key: "fern", name: "Fern", stored: "#277750", light: { glyph: "#067D4D", chip: "#DAF4E4" }, dark: { glyph: "#62D99B", chip: "#0F3924" } },
  { key: "teal", name: "Teal", stored: "#00898B", light: { glyph: "#037879", chip: "#D3F5F4" }, dark: { glyph: "#04D8DA", chip: "#013839" } },
  { key: "sky", name: "Sky", stored: "#0F6F95", light: { glyph: "#07729A", chip: "#D9F1FE" }, dark: { glyph: "#60CBFE", chip: "#043549" } },
  { key: "indigo", name: "Indigo", stored: "#647EBC", light: { glyph: "#4564B3", chip: "#E5EDFE" }, dark: { glyph: "#A0BDFF", chip: "#222F4F" } },
  { key: "violet", name: "Violet", stored: "#8268A8", light: { glyph: "#7754A7", chip: "#F0E8FF" }, dark: { glyph: "#CCABFE", chip: "#36284A" } },
  { key: "orchid", name: "Orchid", stored: "#8B4E78", light: { glyph: "#984781", chip: "#FEE4F4" }, dark: { glyph: "#F999DA", chip: "#44233A" } },
  // Neutral fallback: null color and "Misc"-like categories.
  { key: "slate", name: "Slate", stored: "#6B7280", light: { glyph: "#6B7280", chip: "#EEEFF2" }, dark: { glyph: "#A0A6B1", chip: "#2A2C33" } },
];

/** Entries offered in the editor's swatch grid (10 hues + slate). */
export const PALETTE_CHOICES: PaletteEntry[] = CATEGORY_PALETTE;

const SLATE = CATEGORY_PALETTE[CATEGORY_PALETTE.length - 1];
const BY_KEY = new Map(CATEGORY_PALETTE.map((e) => [e.key, e]));
const BY_STORED = new Map(CATEGORY_PALETTE.map((e) => [e.stored.toUpperCase(), e]));

/** Old Material presets where nearest-color is clearly off, pinned to sensible hues. */
const LEGACY_OVERRIDES: Record<string, string> = {
  "#42A5F5": "sky", // nearest-color gave indigo
  "#66BB6A": "fern", // keeps it distinct from #9CCC65 -> olive
  "#FFA726": "ochre", // nearest-color gave terracotta
  "#78909C": "slate", // blue-grey; chroma just above the grey gate
};

// ---- color math ----------------------------------------------------------

function parseHex(hex: string | null | undefined): [number, number, number] | null {
  if (!hex) return null;
  let h = hex.trim().replace(/^#/, "");
  if (/^[0-9a-fA-F]{3}$/.test(h)) {
    h = h
      .split("")
      .map((c) => c + c)
      .join("");
  }
  if (!/^[0-9a-fA-F]{6}$/.test(h)) return null;
  return [
    parseInt(h.slice(0, 2), 16),
    parseInt(h.slice(2, 4), 16),
    parseInt(h.slice(4, 6), 16),
  ];
}

function toLinear(c8: number): number {
  const c = c8 / 255;
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

/** sRGB (0-255) to OKLab [L, a, b]. */
function toOklab([r8, g8, b8]: [number, number, number]): [number, number, number] {
  const r = toLinear(r8);
  const g = toLinear(g8);
  const b = toLinear(b8);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

const PALETTE_LAB = CATEGORY_PALETTE.map((e) => ({
  entry: e,
  lab: toOklab(parseHex(e.stored)!),
}));

function nearestEntry(hex: string | null | undefined): PaletteEntry {
  const rgb = parseHex(hex);
  if (!rgb) return SLATE;
  const upper = "#" + rgb.map((v) => v.toString(16).padStart(2, "0")).join("").toUpperCase();
  const exact = BY_STORED.get(upper);
  if (exact) return exact;
  const overrideKey = LEGACY_OVERRIDES[upper];
  if (overrideKey) return BY_KEY.get(overrideKey) ?? SLATE;

  const lab = toOklab(rgb);
  if (Math.hypot(lab[1], lab[2]) < 0.03) return SLATE;

  let best = SLATE;
  let bestD = Infinity;
  for (const p of PALETTE_LAB) {
    if (p.entry.key === "slate") continue; // slate only via the chroma gate
    const d =
      (lab[0] - p.lab[0]) ** 2 + (lab[1] - p.lab[1]) ** 2 + (lab[2] - p.lab[2]) ** 2;
    if (d < bestD) {
      bestD = d;
      best = p.entry;
    }
  }
  return best;
}

/** Key of the palette entry nearest to `hex` (slate for null/invalid/grey). */
export function nearestPaletteKey(hex: string | null | undefined): string {
  return nearestEntry(hex).key;
}

const cache = new Map<string, { key: string; glyph: string; chip: string }>();

export function resolveCategoryColor(
  hex: string | null | undefined,
  dark: boolean
): { key: string; glyph: string; chip: string } {
  const id = `${dark ? "d" : "l"}:${(hex ?? "").trim().toUpperCase()}`;
  const hit = cache.get(id);
  if (hit) return hit;
  const e = nearestEntry(hex);
  const tone = dark ? e.dark : e.light;
  const out = { key: e.key, glyph: tone.glyph, chip: tone.chip };
  cache.set(id, out);
  return out;
}

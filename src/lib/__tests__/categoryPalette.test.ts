import { CATEGORY_PALETTE, nearestPaletteKey, resolveCategoryColor } from "../categoryPalette";
import { CATEGORY_ICONS, LEGACY_ICON_MAP, resolveCategoryIcon } from "../categoryIcons";

jest.mock("phosphor-react-native", () => new Proxy({}, { get: () => () => null }));

describe("resolveCategoryColor", () => {
  it("matches every stored hex exactly", () => {
    for (const e of CATEGORY_PALETTE) {
      expect(resolveCategoryColor(e.stored, false)).toEqual({
        key: e.key,
        glyph: e.light.glyph,
        chip: e.light.chip,
      });
    }
  });

  it("is case-insensitive", () => {
    expect(resolveCategoryColor("#a95d6a", false).key).toBe("rose");
    expect(resolveCategoryColor("#0f6f95", false).key).toBe("sky");
  });

  it("falls back to slate for null, undefined and invalid values", () => {
    expect(resolveCategoryColor(null, false).key).toBe("slate");
    expect(resolveCategoryColor(undefined, false).key).toBe("slate");
    expect(resolveCategoryColor("nope", false).key).toBe("slate");
  });

  it("maps greys to slate", () => {
    for (const g of ["#808080", "#8A8F98", "#CCCCCC", "#000000", "#FFFFFF", "#333"]) {
      expect(resolveCategoryColor(g, false).key).toBe("slate");
    }
  });

  it.each([
    ["#FF7043", "terracotta"],
    ["#42A5F5", "sky"],
    ["#66BB6A", "fern"],
    ["#AB47BC", "violet"],
    ["#EC407A", "rose"],
    ["#EF5350", "terracotta"],
    ["#FFA726", "ochre"],
    ["#26A69A", "teal"],
    ["#78909C", "slate"],
    ["#5C6BC0", "indigo"],
    ["#26C6DA", "teal"],
    ["#9CCC65", "olive"],
  ])("legacy preset %s -> %s", (hex, key) => {
    expect(nearestPaletteKey(hex)).toBe(key);
  });

  it("returns dark values when dark is true", () => {
    const rose = CATEGORY_PALETTE.find((e) => e.key === "rose")!;
    expect(resolveCategoryColor("#A95D6A", true)).toEqual({
      key: "rose",
      glyph: rose.dark.glyph,
      chip: rose.dark.chip,
    });
    expect(resolveCategoryColor(null, true).glyph).toBe("#A0A6B1");
  });

  it("memoizes results", () => {
    expect(resolveCategoryColor("#FF7043", false)).toBe(resolveCategoryColor("#FF7043", false));
  });
});

describe("resolveCategoryIcon", () => {
  it("maps legacy Ionicons names", () => {
    expect(resolveCategoryIcon("restaurant")).toBe("ForkKnife");
    expect(resolveCategoryIcon("bag-handle")).toBe("ShoppingBag");
    expect(resolveCategoryIcon("swap-horizontal")).toBe("ArrowsLeftRight");
    expect(resolveCategoryIcon("cash-outline")).toBe("HandCoins");
  });

  it("passes through curated Phosphor names", () => {
    expect(resolveCategoryIcon("FilmSlate")).toBe("FilmSlate");
  });

  it("falls back to Tag for unknown or empty values", () => {
    expect(resolveCategoryIcon("does-not-exist")).toBe("Tag");
    expect(resolveCategoryIcon(null)).toBe("Tag");
    expect(resolveCategoryIcon(undefined)).toBe("Tag");
  });

  it("only maps legacy names to curated icons or Tag", () => {
    const known = new Set([...CATEGORY_ICONS.map((i) => i.name), "Tag"]);
    for (const v of Object.values(LEGACY_ICON_MAP)) expect(known.has(v)).toBe(true);
  });
});

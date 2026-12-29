import { describe, expect, it } from "vitest";
import {
  categoryNavLinks,
  estimateTextWidth,
  fitsInDrawer,
  fitsInHeader,
  foldedMenus,
  shopLinks,
} from "@/lib/catalog/navigation";
import type { CategorySummary } from "@/lib/types/catalog";

const category = (name: string, overrides: Partial<CategorySummary> = {}): CategorySummary => ({
  slug: name.toLowerCase(),
  name,
  tileSubtitle: null,
  imageUrl: null,
  showInNav: true,
  showOnHome: true,
  ...overrides,
});

const linksOf = (...names: string[]) =>
  names.map((label, index) => ({ label, href: `/kategoria/${index}` }));

const seeded = linksOf("Pistolety", "Magazynki", "Organizery", "Akcesoria");

describe("categoryNavLinks", () => {
  it("keeps the order and leaves out what the panel hides from the menu", () => {
    const links = categoryNavLinks([
      category("Organizery"),
      category("Ukryta", { showInNav: false }),
      category("Akcesoria", { showOnHome: false }),
    ]);

    expect(links).toEqual([
      { label: "Organizery", href: "/kategoria/organizery" },
      { label: "Akcesoria", href: "/kategoria/akcesoria" },
    ]);
  });
});

describe("shopLinks", () => {
  it("still leads somewhere without categories", () => {
    expect(shopLinks([])).toEqual([{ label: "Wszystkie produkty", href: "/sklep" }]);
  });
});

describe("estimateTextWidth", () => {
  // Measured in Chromium with Barlow 600 at 16 px.
  it.each([
    ["Pistolety", 62.3],
    ["Magazynki", 73.2],
    ["Na zamówienie", 105.8],
    ["Wszystkie produkty", 137.6],
  ])("is never below the real width of %s and close to it", (text, measured) => {
    expect(estimateTextWidth(text)).toBeGreaterThanOrEqual(measured);
    expect(estimateTextWidth(text)).toBeLessThan(measured * 1.05);
  });

  it("does not add width for Polish accents", () => {
    expect(estimateTextWidth("ąęśżźćńó")).toBe(estimateTextWidth("aeszzcno"));
  });

  it("counts an unknown character as a wide one", () => {
    expect(estimateTextWidth("Ж")).toBeGreaterThan(estimateTextWidth("M"));
  });
});

describe("fitsInHeader", () => {
  it("shows the categories of the shop and an empty list in the row", () => {
    expect(fitsInHeader(seeded)).toBe(true);
    expect(fitsInHeader([])).toBe(true);
  });

  it("depends on the number of categories", () => {
    expect(fitsInHeader([...seeded, ...linksOf("Latarki")])).toBe(false);
  });

  it("depends on the length of the names", () => {
    expect(fitsInHeader(linksOf("Uchwyty magnetyczne na broń długą", "Słuchawki i okulary"))).toBe(
      false,
    );
  });
});

describe("fitsInDrawer", () => {
  it("allows five short names", () => {
    expect(fitsInDrawer([...seeded, ...linksOf("Latarki")])).toBe(true);
    expect(fitsInDrawer([...seeded, ...linksOf("Latarki", "Stojaki")])).toBe(false);
  });

  it("counts a name that wraps as two rows", () => {
    const long = "Uchwyty magnetyczne na broń długą";

    expect(fitsInDrawer([...seeded, ...linksOf(long)])).toBe(false);
  });
});

describe("foldedMenus", () => {
  const five = ["Pistolety", "Magazynki", "Organizery", "Akcesoria", "Latarki"];

  it("counts only the categories shown in the menu", () => {
    const categories = five.map((name) => category(name));
    expect(foldedMenus(categories.slice(0, 4))).toEqual({ header: false, drawer: false });
    // A fifth one folds the row of a computer, but still fits on a phone.
    expect(foldedMenus(categories)).toEqual({ header: true, drawer: false });
    expect(foldedMenus([...categories, category("Stojaki")])).toEqual({
      header: true,
      drawer: true,
    });
    expect(
      foldedMenus([...categories.slice(0, 4), category("Latarki", { showInNav: false })]),
    ).toEqual({ header: false, drawer: false });
  });
});

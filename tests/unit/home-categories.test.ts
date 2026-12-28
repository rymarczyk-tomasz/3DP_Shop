import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CategoryTiles } from "@/components/shop/CategoryTiles";
import { FeaturedProducts } from "@/components/shop/FeaturedProducts";

const items = [{ id: "1", categorySlug: "ukryta", card: "Uchwyt" }];

describe("home page without categories to show", () => {
  it("has no empty tiles navigation", () => {
    expect(renderToStaticMarkup(createElement(CategoryTiles, { categories: [] }))).toBe("");
  });

  it("keeps the featured products and drops the filters", () => {
    const html = renderToStaticMarkup(createElement(FeaturedProducts, { items, filters: [] }));

    expect(html).toContain("Uchwyt");
    expect(html).not.toContain("<button");
  });

  it("offers the filters that are left", () => {
    const filters = [{ slug: "organizery", name: "Organizery" }];
    const html = renderToStaticMarkup(createElement(FeaturedProducts, { items, filters }));

    expect(html).toContain("Wszystkie");
    expect(html).toContain("Organizery");
  });
});

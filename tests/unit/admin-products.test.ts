import { describe, expect, it } from "vitest";
import { parseProductListFilter, productsHref } from "@/lib/admin/product-paths";

describe("the address of the product list", () => {
  it("keeps every filter", () => {
    const filter = {
      phrase: "uchwyt & latarkę",
      categorySlug: "organizery",
      stock: "made_to_order",
      visibility: "deleted",
      page: 3,
    } as const;
    const url = new URL(productsHref(filter), "http://localhost");
    expect(url.pathname).toBe("/admin/produkty");
    expect(url.searchParams.get("dostepnosc")).toBe("na-zamowienie");
    expect(parseProductListFilter(Object.fromEntries(url.searchParams))).toEqual(filter);
  });

  it("ignores values it does not know", () => {
    expect(
      parseProductListFilter({
        szukaj: "  ",
        kategoria: "../x",
        dostepnosc: "constructor",
        widocznosc: ["ukryte", "widoczne"],
        strona: "-2",
      }),
    ).toEqual({ visibility: "hidden", page: 1 });
    expect(productsHref({ page: 1 })).toBe("/admin/produkty");
  });

  it("cuts a phrase that is far too long", () => {
    expect(parseProductListFilter({ szukaj: "a".repeat(500) }).phrase).toHaveLength(100);
  });
});

import { describe, expect, it } from "vitest";
import { ProductAvailability, ProductBadge } from "@/generated/prisma/enums";
import { getProductBadge } from "@/lib/catalog/badges";
import {
  buildListing,
  buildListingHref,
  filterReadyProducts,
  isDefaultListingView,
  paginate,
  productsPerPage,
  sortProducts,
} from "@/lib/catalog/listing";
import { toCatalogProduct, toCatalogProducts } from "@/lib/catalog/product-view";
import { escapeLikePattern, splitSearchTerms } from "@/lib/catalog/search";
import { parseCatalogQuery, parseSearchQuery, slugSchema } from "@/lib/validation/catalog";
import type { CatalogProduct, CatalogProductRecord } from "@/lib/types/catalog";

const now = new Date("2026-11-15T12:00:00.000Z");

const record = (overrides: Partial<CatalogProductRecord> = {}): CatalogProductRecord => ({
  id: "id",
  slug: "produkt",
  name: "Produkt",
  categorySlug: "kategoria",
  categoryName: "Kategoria",
  availability: ProductAvailability.READY,
  leadTimeDays: null,
  salesPaused: false,
  featured: false,
  badge: null,
  createdAt: "2026-01-01T00:00:00.000Z",
  image: null,
  priceRanges: [
    {
      effectiveGross: 1000,
      regularGross: 1000,
      source: "BASE",
      promotionId: null,
      validFrom: "2026-01-01T00:00:00.000Z",
      validTo: null,
    },
  ],
  ...overrides,
});

const product = (
  name: string,
  gross: number,
  overrides: Partial<CatalogProductRecord> = {},
): CatalogProduct => {
  const [range] = record().priceRanges;
  const view = toCatalogProduct(
    record({
      name,
      priceRanges: range ? [{ ...range, effectiveGross: gross, regularGross: gross }] : [],
      ...overrides,
    }),
    now,
  );
  if (!view) {
    throw new Error("Expected a price");
  }
  return view;
};

const names = (products: readonly CatalogProduct[]) => products.map(({ name }) => name);

describe("getProductBadge", () => {
  const base = {
    salesPaused: false,
    isReduced: false,
    availability: ProductAvailability.READY,
    badge: null,
  };

  it("has no badge by default", () => {
    expect(getProductBadge(base)).toBeNull();
  });

  it("follows the order from the design: paused, sale, made to order, manual", () => {
    const all = {
      salesPaused: true,
      isReduced: true,
      availability: ProductAvailability.MADE_TO_ORDER,
      badge: ProductBadge.BESTSELLER,
    };

    expect(getProductBadge(all)).toBe("UNAVAILABLE");
    expect(getProductBadge({ ...all, salesPaused: false })).toBe("SALE");
    expect(getProductBadge({ ...all, salesPaused: false, isReduced: false })).toBe("MADE_TO_ORDER");
    expect(getProductBadge({ ...base, badge: ProductBadge.NEW })).toBe("NEW");
  });
});

describe("toCatalogProduct", () => {
  it("revives cached dates and adds the price, badge and dispatch time", () => {
    const view = toCatalogProduct(
      record({ availability: ProductAvailability.MADE_TO_ORDER, leadTimeDays: 7 }),
      now,
    );

    expect(view).toMatchObject({
      price: { gross: 1000, isReduced: false },
      badgeKind: "MADE_TO_ORDER",
      dispatchDays: 7,
    });
    expect(view).not.toHaveProperty("priceRanges");
  });

  it("computes the price from the current time, not from the time of caching", () => {
    const sale = record({
      priceRanges: [
        {
          effectiveGross: 1000,
          regularGross: 1000,
          source: "BASE",
          promotionId: null,
          validFrom: "2026-01-01T00:00:00.000Z",
          validTo: "2026-11-20T00:00:00.000Z",
        },
        {
          effectiveGross: 800,
          regularGross: 1000,
          source: "PRODUCT_SALE",
          promotionId: null,
          validFrom: "2026-11-20T00:00:00.000Z",
          validTo: null,
        },
      ],
    });

    expect(toCatalogProduct(sale, now)?.price.gross).toBe(1000);
    expect(toCatalogProduct(sale, new Date("2026-11-21T00:00:00.000Z"))?.badgeKind).toBe("SALE");
  });

  it("leaves out a product without a current price", () => {
    expect(toCatalogProducts([record(), record({ priceRanges: [] })], now)).toHaveLength(1);
  });
});

describe("sortProducts", () => {
  const products = [
    product("Beta", 3000, { createdAt: "2026-03-01T00:00:00.000Z" }),
    product("Alfa", 1000, { createdAt: "2026-01-01T00:00:00.000Z", featured: true }),
    product("Żeton", 2000, {
      createdAt: "2026-02-01T00:00:00.000Z",
      badge: ProductBadge.BESTSELLER,
    }),
  ];

  it("puts bestsellers and featured products first", () => {
    expect(names(sortProducts(products, "popularne"))).toEqual(["Żeton", "Alfa", "Beta"]);
  });

  it("sorts by effective price both ways", () => {
    expect(names(sortProducts(products, "cena-rosnaco"))).toEqual(["Alfa", "Żeton", "Beta"]);
    expect(names(sortProducts(products, "cena-malejaco"))).toEqual(["Beta", "Żeton", "Alfa"]);
  });

  it("sorts by date with the newest first", () => {
    expect(names(sortProducts(products, "najnowsze"))).toEqual(["Beta", "Żeton", "Alfa"]);
  });

  it("breaks ties by the Polish alphabet", () => {
    const tied = [product("Ćma", 1000), product("Dach", 1000), product("Cel", 1000)];

    expect(names(sortProducts(tied, "cena-rosnaco"))).toEqual(["Cel", "Ćma", "Dach"]);
  });

  it("does not change the input", () => {
    const input = [product("B", 2), product("A", 1)];

    sortProducts(input, "cena-rosnaco");

    expect(names(input)).toEqual(["B", "A"]);
  });
});

describe("filterReadyProducts", () => {
  it("keeps only products that can ship straight away", () => {
    const products = [
      product("Gotowy", 1000),
      product("Na zamówienie", 1000, { availability: ProductAvailability.MADE_TO_ORDER }),
      product("Wstrzymany", 1000, { salesPaused: true }),
    ];

    expect(names(filterReadyProducts(products))).toEqual(["Gotowy"]);
  });
});

describe("paginate", () => {
  const items = [1, 2, 3, 4, 5];

  it("returns the requested page", () => {
    expect(paginate(items, 2, 2)).toEqual({ items: [3, 4], page: 2, totalPages: 3 });
  });

  it("returns no items past the last page", () => {
    expect(paginate(items, 9, 2).items).toEqual([]);
  });

  it("counts one page for an empty list", () => {
    expect(paginate([], 1, 2).totalPages).toBe(1);
  });
});

describe("buildListing", () => {
  const products = Array.from({ length: productsPerPage + 1 }, (_, index) =>
    product(`Produkt ${index}`, 1000 + index, { salesPaused: index === 0 }),
  );

  it("sorts before it cuts the list into pages", () => {
    const query = { sort: "cena-malejaco", readyOnly: false } as const;

    expect(names(buildListing(products, { ...query, page: 1 }).items)[0]).toBe("Produkt 12");
    const last = buildListing(products, { ...query, page: 2 });
    expect(names(last.items)).toEqual(["Produkt 0"]);
    expect(last.totalPages).toBe(2);
  });

  it("counts the pages after the filter", () => {
    const ready = buildListing(products, { sort: "popularne", readyOnly: true, page: 1 });

    expect(ready.items).toHaveLength(productsPerPage);
    expect(ready.totalPages).toBe(1);
  });
});

describe("isDefaultListingView", () => {
  it("is the view without sorting and filters", () => {
    expect(isDefaultListingView({ sort: "popularne", readyOnly: false })).toBe(true);
    expect(isDefaultListingView({ sort: "najnowsze", readyOnly: false })).toBe(false);
    expect(isDefaultListingView({ sort: "popularne", readyOnly: true })).toBe(false);
  });
});

describe("buildListingHref", () => {
  it("leaves out unset parameters", () => {
    expect(buildListingHref("/szukaj", { q: undefined })).toBe("/szukaj");
  });

  it("encodes values", () => {
    expect(buildListingHref("/szukaj", { q: "50% & więcej", page: 2 })).toBe(
      "/szukaj?q=50%25+%26+wi%C4%99cej&page=2",
    );
  });
});

describe("splitSearchTerms", () => {
  it("splits on whitespace and removes duplicates", () => {
    expect(splitSearchTerms("  Uchwyt   na uchwyt\tmagazynki ")).toEqual([
      "uchwyt",
      "na",
      "magazynki",
    ]);
  });

  it("returns nothing for a blank query", () => {
    expect(splitSearchTerms("   ")).toEqual([]);
  });

  it("limits the number of terms", () => {
    expect(splitSearchTerms("a b c d e f g h i j")).toHaveLength(8);
  });
});

describe("escapeLikePattern", () => {
  it("escapes the LIKE wildcards and the escape character", () => {
    expect(escapeLikePattern("50%_a\\b")).toBe("50\\%\\_a\\\\b");
  });

  it("leaves plain text alone", () => {
    expect(escapeLikePattern("latarkę")).toBe("latarkę");
  });
});

describe("parseCatalogQuery", () => {
  it("uses defaults for an empty query", () => {
    expect(parseCatalogQuery({})).toEqual({ sort: "popularne", page: 1, readyOnly: false });
  });

  it("reads valid parameters", () => {
    expect(parseCatalogQuery({ sort: "cena-malejaco", page: "3", gotowe: "1" })).toEqual({
      sort: "cena-malejaco",
      page: 3,
      readyOnly: true,
    });
  });

  it.each([
    [{ sort: "hack" }],
    [{ page: "abc" }],
    [{ page: "0" }],
    [{ page: "-1" }],
    [{ page: "1.5" }],
    [{ page: "99999999" }],
    [{ gotowe: "tak" }],
  ])("falls back to defaults for %j", (query) => {
    expect(parseCatalogQuery(query)).toEqual({ sort: "popularne", page: 1, readyOnly: false });
  });

  it("uses the first value of a repeated parameter", () => {
    expect(parseCatalogQuery({ page: ["2", "5"] }).page).toBe(2);
  });
});

describe("parseSearchQuery", () => {
  it("trims the query", () => {
    expect(parseSearchQuery({ q: "  latarka " })).toEqual({ q: "latarka", page: 1 });
  });

  it("limits the query length", () => {
    expect(parseSearchQuery({ q: "a".repeat(500) }).q).toHaveLength(100);
  });

  it("treats a missing query as empty", () => {
    expect(parseSearchQuery({}).q).toBe("");
  });
});

describe("slugSchema", () => {
  it("accepts a shop slug", () => {
    expect(slugSchema.safeParse("uchwyt-na-3-magazynki").success).toBe(true);
  });

  it.each(["Uchwyt", "a--b", "-a", "a/b", "żółć", "", "a".repeat(201)])("rejects %s", (slug) => {
    expect(slugSchema.safeParse(slug).success).toBe(false);
  });
});

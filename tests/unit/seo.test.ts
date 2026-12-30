import { plainToRichText } from "@/lib/rich-text/plain";
import { describe, expect, it } from "vitest";
import { ProductAvailability } from "@/generated/prisma/enums";
import {
  breadcrumbJsonLd,
  faqJsonLd,
  itemListJsonLd,
  organizationJsonLd,
  productJsonLd,
  serializeJsonLd,
  websiteJsonLd,
} from "@/lib/seo/json-ld";
import { buildCategoryMetadata, buildPageMetadata, buildProductMetadata } from "@/lib/seo/metadata";
import { defaultCatalogSort, type ListingQuery } from "@/lib/catalog/listing";
import { catalogContent } from "@/content/pl/catalog";
import { homeContent } from "@/content/pl/home";
import { customOrderContent, legalPages } from "@/content/pl/legal";
import { withdrawalFormContent } from "@/content/pl/withdrawal-form";
import { absoluteUrl } from "@/lib/seo/site";
import type { CategoryPageRecord, ProductPageRecord } from "@/lib/types/catalog";
import type { ResolvedPrice } from "@/lib/types/pricing";

const regularPrice: ResolvedPrice = {
  gross: 5999,
  regularGross: 5999,
  isReduced: false,
  lowestPrice30dGross: null,
  reducedUntil: null,
};

const jsonLdProduct: Parameters<typeof productJsonLd>[0] = {
  slug: "uchwyt",
  name: "Uchwyt",
  description: "Opis",
  sku: "3DP-1",
  images: [{ url: "/zdjecie.webp", alt: "Uchwyt" }],
  price: regularPrice,
  availability: ProductAvailability.READY,
  salesPaused: false,
  reviews: null,
};

const pageProduct = (overrides: Partial<ProductPageRecord> = {}): ProductPageRecord => ({
  id: "id",
  slug: "uchwyt",
  name: "Uchwyt na latarkę",
  categorySlug: "akcesoria-strzeleckie",
  categoryName: "Akcesoria",
  availability: ProductAvailability.READY,
  leadTimeDays: null,
  salesPaused: false,
  featured: false,
  badge: null,
  createdAt: "2026-01-01T00:00:00.000Z",
  image: null,
  priceRanges: [],
  description: "Uchwyt na latarkę do montażu wewnątrz szafy lub sejfu.",
  richDescription: plainToRichText("Uchwyt na latarkę do montażu wewnątrz szafy lub sejfu."),
  sku: "3DP-1",
  fitsText: null,
  material: null,
  color: null,
  mounting: null,
  dimensions: null,
  safetyWarnings: null,
  safetyInfo: null,
  weightGrams: null,
  maxQuantityPerOrder: 10,
  seoTitle: null,
  seoDescription: null,
  images: [],
  faqs: [],
  related: [],
  ...overrides,
});

const category: CategoryPageRecord = {
  slug: "organizery",
  name: "Organizery",
  description: "Opis kategorii.",
  longDescription: null,
  imageUrl: null,
  seoTitle: null,
  seoDescription: null,
  faqs: [],
  products: [],
};

describe("serializeJsonLd", () => {
  it("cannot close the script tag", () => {
    const serialized = serializeJsonLd({ name: "</script><script>alert(1)</script>" });

    expect(serialized).not.toContain("<");
    expect(JSON.parse(serialized)).toEqual({ name: "</script><script>alert(1)</script>" });
  });
});

describe("productJsonLd", () => {
  const offers = (input: typeof jsonLdProduct) =>
    productJsonLd(input).offers as Record<string, unknown>;

  it("describes the product and its offer", () => {
    const data = productJsonLd(jsonLdProduct);

    expect(data).toMatchObject({
      "@type": "Product",
      sku: "3DP-1",
      brand: { name: "3DP" },
      image: [absoluteUrl("/zdjecie.webp")],
    });
    expect(offers(jsonLdProduct)).toMatchObject({
      priceCurrency: "PLN",
      price: "59.99",
      availability: "https://schema.org/InStock",
    });
  });

  it("has a rating and reviews only when the shop shows some", () => {
    expect(productJsonLd(jsonLdProduct)).not.toHaveProperty("aggregateRating");
    const review = {
      rating: 4,
      body: null,
      createdAt: "2027-01-01T10:00:00.000Z",
      publishedAt: "2027-01-02T10:00:00.000Z",
    };
    const data = productJsonLd({
      ...jsonLdProduct,
      reviews: {
        average: 4.5,
        count: 7,
        reviews: [
          { ...review, id: "1", authorName: "Jan" },
          // The customer's data was deleted.
          { ...review, id: "2", authorName: "" },
        ],
      },
    });
    expect(data.aggregateRating).toMatchObject({ ratingValue: 4.5, reviewCount: 7 });
    expect(data.review).toEqual([
      {
        "@type": "Review",
        author: { "@type": "Person", name: "Jan" },
        datePublished: "2027-01-02",
        reviewRating: { "@type": "Rating", ratingValue: 4, bestRating: 5, worstRating: 1 },
      },
    ]);
  });

  it("marks a made-to-order product", () => {
    const input = { ...jsonLdProduct, availability: ProductAvailability.MADE_TO_ORDER };

    expect(offers(input).availability).toBe("https://schema.org/MadeToOrder");
  });

  it("marks a paused product as out of stock, whatever its availability", () => {
    const input = {
      ...jsonLdProduct,
      availability: ProductAvailability.MADE_TO_ORDER,
      salesPaused: true,
    };

    expect(offers(input).availability).toBe("https://schema.org/OutOfStock");
  });

  it("adds priceValidUntil only for a sale with an end date", () => {
    const price = { ...regularPrice, reducedUntil: new Date("2026-11-30T00:00:00.000Z") };

    expect(offers({ ...jsonLdProduct, price }).priceValidUntil).toBe("2026-11-30");
    expect(offers(jsonLdProduct)).not.toHaveProperty("priceValidUntil");
  });

  it("never includes a rating", () => {
    expect(productJsonLd(jsonLdProduct)).not.toHaveProperty("aggregateRating");
  });
});

describe("structured data for pages", () => {
  it("numbers the breadcrumbs from 1 with absolute URLs", () => {
    const data = breadcrumbJsonLd([
      { name: "Sklep", path: "/" },
      { name: "Organizery", path: "/kategoria/organizery" },
    ]);

    expect(data.itemListElement).toEqual([
      { "@type": "ListItem", position: 1, name: "Sklep", item: absoluteUrl("/") },
      {
        "@type": "ListItem",
        position: 2,
        name: "Organizery",
        item: absoluteUrl("/kategoria/organizery"),
      },
    ]);
  });

  it("maps FAQ entries", () => {
    expect(faqJsonLd([{ question: "Pytanie?", answer: "Odpowiedź" }]).mainEntity).toEqual([
      {
        "@type": "Question",
        name: "Pytanie?",
        acceptedAnswer: { "@type": "Answer", text: "Odpowiedź" },
      },
    ]);
  });

  it("describes the organisation and the site search", () => {
    const nothing = { company: null, contact: { email: null, phone: null } };
    const organization = organizationJsonLd(["https://allegro.pl/sklep"], nothing);
    expect(organization).toMatchObject({
      "@type": "Organization",
      sameAs: ["https://allegro.pl/sklep"],
    });
    expect(organization).not.toHaveProperty("contactPoint");
    expect(
      organizationJsonLd([], { ...nothing, contact: { email: null, phone: "600100200" } }),
    ).toMatchObject({ contactPoint: { telephone: "+48600100200" } });
    expect(websiteJsonLd().potentialAction).toMatchObject({
      "@type": "SearchAction",
      "query-input": "required name=search_term_string",
    });
  });
});

describe("buildPageMetadata", () => {
  const input = { title: "Tytuł", description: "Opis", path: "/strona" };

  it("sets the canonical address and Polish Open Graph data", () => {
    const metadata = buildPageMetadata(input);

    expect(metadata.alternates?.canonical).toBe("/strona");
    expect(metadata.openGraph).toMatchObject({ locale: "pl_PL", url: "/strona" });
    expect(metadata.robots).toBeUndefined();
  });

  it("keeps links followed on a noindex page", () => {
    expect(buildPageMetadata({ ...input, noindex: true }).robots).toEqual({
      index: false,
      follow: true,
    });
  });

  it("shares a raster image, and the logo instead of the SVG placeholder", () => {
    const photo = buildPageMetadata({ ...input, image: { url: "/a.webp", alt: "A" } });
    const placeholder = buildPageMetadata({ ...input, image: { url: "/a.svg", alt: "A" } });

    expect(photo.openGraph?.images).toEqual([{ url: "/a.webp", alt: "A" }]);
    expect(placeholder.openGraph?.images).toEqual([
      expect.objectContaining({ url: "/brand/og.png", width: 1200, height: 630 }),
    ]);
  });
});

describe("buildProductMetadata", () => {
  const titleOf = (metadata: ReturnType<typeof buildProductMetadata>) =>
    (metadata.title as { absolute: string }).absolute;

  it("builds the title from the name, the category and the brand", () => {
    expect(titleOf(buildProductMetadata(pageProduct()))).toBe(
      "Uchwyt na latarkę – Akcesoria | 3DP",
    );
  });

  it("keeps long titles near 60 characters", () => {
    const name = "Uchwyt magnetyczny na pistolet + 2 magazynki";
    const title = titleOf(
      buildProductMetadata(pageProduct({ name, categoryName: "Pistolety i rewolwery" })),
    );

    expect(title).toBe(`${name} | 3DP`);
    expect(title.length).toBeLessThanOrEqual(60);
  });

  it("prefers the SEO fields from the panel", () => {
    const metadata = buildProductMetadata(
      pageProduct({ seoTitle: "Własny tytuł", seoDescription: "Własny opis" }),
    );

    expect(titleOf(metadata)).toBe("Własny tytuł | 3DP");
    expect(metadata.description).toBe("Własny opis");
  });

  it("mentions compatibility and ends with a call to action", () => {
    const { description } = buildProductMetadata(pageProduct({ fitsText: "Glock 17" }));

    expect(description).toContain("Pasuje do: Glock 17.");
    expect(description).toMatch(/zamów online\.$/);
  });

  it("keeps a long description within 160 characters, cut at a word", () => {
    const { description } = buildProductMetadata(
      pageProduct({ description: "słowo ".repeat(60).trim() }),
    );

    expect(description?.length).toBeLessThanOrEqual(160);
    expect(description).toMatch(/słowo… Sprawdź/);
  });
});

const firstPage: ListingQuery = { sort: defaultCatalogSort, page: 1, readyOnly: false };

describe("buildCategoryMetadata", () => {
  it("is indexable with a clean canonical on the first page", () => {
    const metadata = buildCategoryMetadata(category, firstPage);

    expect(metadata.alternates?.canonical).toBe("/kategoria/organizery");
    expect(metadata.robots).toBeUndefined();
  });

  it("gives a further page its own canonical and title", () => {
    const metadata = buildCategoryMetadata(category, { ...firstPage, page: 2 });

    expect(metadata.alternates?.canonical).toBe("/kategoria/organizery?page=2");
    expect(metadata.title).toEqual({ absolute: "Organizery – strona 2 | 3DP" });
  });

  it.each<[string, Partial<ListingQuery>]>([
    ["sorted", { sort: "cena-rosnaco" }],
    ["filtered", { readyOnly: true }],
  ])("points a %s view at the clean address with noindex", (_, view) => {
    const metadata = buildCategoryMetadata(category, { ...firstPage, page: 2, ...view });

    expect(metadata.alternates?.canonical).toBe("/kategoria/organizery");
    expect(metadata.robots).toEqual({ index: false, follow: true });
  });
});

describe("what the category form leaves empty", () => {
  it("falls back to the start of the description, on one line", () => {
    const description = `Pierwsze zdanie.\n${"Bardzo długi opis kategorii. ".repeat(10)}`;
    const metadata = buildCategoryMetadata({ ...category, description }, firstPage);

    expect(metadata.description).toMatch(/^Pierwsze zdanie\. Bardzo długi/);
    expect(metadata.description!.length).toBeLessThanOrEqual(160);
  });

  it("shares the photo of the category when it has one", () => {
    const imageUrl = "/media/categories/a.webp";
    const withPhoto = buildCategoryMetadata({ ...category, imageUrl }, firstPage);

    expect(withPhoto.openGraph?.images).toEqual([{ url: imageUrl, alt: "Organizery" }]);
    expect(buildCategoryMetadata(category, firstPage).openGraph?.images).toEqual([
      expect.objectContaining({ url: "/brand/og.png" }),
    ]);
  });
});

describe("the page with every product", () => {
  const { metaTitle, metaDescription } = catalogContent.allProducts;

  it("has a title and a description of the length search results show", () => {
    expect(`${metaTitle} | 3DP`.length).toBeLessThanOrEqual(60);
    expect(metaDescription.length).toBeGreaterThanOrEqual(140);
    expect(metaDescription.length).toBeLessThanOrEqual(160);
  });
});

describe("the texts of the pages in the code", () => {
  const pages = [
    homeContent,
    customOrderContent,
    withdrawalFormContent,
    ...Object.values(legalPages),
  ];

  it.each(pages.map(({ metaDescription }) => [metaDescription]))(
    "have a description of the length search results show: %s",
    (description) => {
      expect(description.length).toBeGreaterThanOrEqual(130);
      expect(description.length).toBeLessThanOrEqual(160);
    },
  );
});

describe("itemListJsonLd", () => {
  it("continues the positions on a further page", () => {
    const list = itemListJsonLd([{ name: "Uchwyt", slug: "uchwyt" }], 13);

    expect(list).toMatchObject({
      "@type": "ItemList",
      itemListElement: [
        { "@type": "ListItem", position: 13, name: "Uchwyt", url: absoluteUrl("/produkt/uchwyt") },
      ],
    });
  });
});

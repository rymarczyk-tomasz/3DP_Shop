import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  fetchAllegroRating,
  fetchAllProducts,
  fetchCategories,
  fetchCategoryPage,
  fetchFeaturedProducts,
  fetchLowestInpostPrice,
  fetchProductPage,
  fetchSearchResults,
  fetchSitemapEntries,
} from "@/lib/catalog/queries";
import { db } from "@/lib/db";
import { rebuildPriceTimeline } from "@/lib/pricing/price-store";

const prefix = "catalog-test";
const categorySlug = `${prefix}-category`;

type ProductFixture = {
  key: string;
  name: string;
  description?: string;
  status?: "DRAFT" | "ACTIVE" | "HIDDEN";
  deleted?: boolean;
  featured?: boolean;
  salesPaused?: boolean;
};

const fixtures: ProductFixture[] = [
  { key: "flashlight", name: "Uchwyt na latarkę", featured: true },
  { key: "magazines", name: "Uchwyt magnetyczny na 3 magazynki" },
  { key: "ammo", name: "Organizer", description: "Mieści amunicję i żółć łódzką." },
  { key: "percent", name: "Stojak 50% większy" },
  { key: "underscore", name: "Półka model_x" },
  { key: "paused", name: "Wstrzymany organizer", salesPaused: true },
  { key: "draft", name: "Szkic latarkę", status: "DRAFT" },
  { key: "hidden", name: "Ukryta latarkę", status: "HIDDEN" },
  { key: "deleted", name: "Usunięta latarkę", deleted: true },
];

const slugOf = (key: string) => `${prefix}-${key}`;

async function removeFixtures() {
  await db.redirect.deleteMany({ where: { fromPath: { contains: prefix } } });
  await db.faqItem.deleteMany({ where: { product: { slug: { startsWith: prefix } } } });
  await db.priceHistory.deleteMany({ where: { product: { slug: { startsWith: prefix } } } });
  await db.productImage.deleteMany({ where: { product: { slug: { startsWith: prefix } } } });
  await db.product.deleteMany({ where: { slug: { startsWith: prefix } } });
  await db.category.deleteMany({ where: { slug: { startsWith: prefix } } });
}

async function searchSlugs(query: string) {
  const results = await fetchSearchResults(query);
  return results.map(({ slug }) => slug).filter((slug) => slug.startsWith(prefix));
}

beforeAll(async () => {
  await removeFixtures();
  const category = await db.category.create({
    data: {
      slug: categorySlug,
      name: "Catalog test",
      sortOrder: 99,
      faqs: { create: [{ question: "Pytanie?", answer: "Odpowiedź" }] },
    },
  });

  for (const fixture of fixtures) {
    const { id } = await db.product.create({
      data: {
        slug: slugOf(fixture.key),
        sku: `TEST-CATALOG-${fixture.key}`,
        name: fixture.name,
        description: fixture.description ?? "Opis testowy.",
        priceGross: 1000,
        status: fixture.status ?? "ACTIVE",
        deletedAt: fixture.deleted ? new Date() : null,
        featured: fixture.featured ?? false,
        salesPaused: fixture.salesPaused ?? false,
        categoryId: category.id,
        images: {
          create: [
            { url: "/druga.webp", alt: "Druga", sortOrder: 1 },
            { url: "/pierwsza.webp", alt: "Pierwsza", sortOrder: 0 },
          ],
        },
      },
    });
    await rebuildPriceTimeline(id);
  }

  await db.redirect.createMany({
    data: [
      { fromPath: `/produkt/${prefix}-old`, toPath: `/produkt/${slugOf("flashlight")}` },
      { fromPath: `/kategoria/${prefix}-old`, toPath: `/kategoria/${categorySlug}` },
    ],
  });
});

afterAll(removeFixtures);

describe("fetchSearchResults", () => {
  it.each(["latarke", "LATARKE", "latarkę", "LATARKĘ", "Latarke"])(
    "ignores diacritics and case for %s",
    async (query) => {
      expect(await searchSlugs(query)).toEqual([slugOf("flashlight")]);
    },
  );

  it("matches every word in any position", async () => {
    expect(await searchSlugs("uchwyt na magazynki")).toEqual([slugOf("magazines")]);
    expect(await searchSlugs("magazynki uchwyt")).toEqual([slugOf("magazines")]);
  });

  it("requires all the words", async () => {
    expect(await searchSlugs("uchwyt pralka")).toEqual([]);
  });

  it("searches the description and folds its Polish letters too", async () => {
    expect(await searchSlugs("amunicje")).toEqual([slugOf("ammo")]);
    expect(await searchSlugs("zolc lodzka")).toEqual([slugOf("ammo")]);
  });

  it("treats % and _ as plain characters", async () => {
    expect(await searchSlugs("50%")).toEqual([slugOf("percent")]);
    expect(await searchSlugs("5%")).toEqual([]);
    expect(await searchSlugs("%")).toEqual([slugOf("percent")]);
    expect(await searchSlugs("model_x")).toEqual([slugOf("underscore")]);
    expect(await searchSlugs("mode__x")).toEqual([]);
    expect(await searchSlugs("_")).toEqual([slugOf("underscore")]);
  });

  it("treats a backslash and quotes as plain characters", async () => {
    expect(await searchSlugs("\\")).toEqual([]);
    expect(await searchSlugs(`' OR 1=1 --`)).toEqual([]);
  });

  it("finds a paused product but no draft, hidden or deleted one", async () => {
    expect(await searchSlugs("wstrzymany")).toEqual([slugOf("paused")]);
    expect(await searchSlugs("szkic")).toEqual([]);
    expect(await searchSlugs("ukryta")).toEqual([]);
    expect(await searchSlugs("usunieta")).toEqual([]);
  });

  it("returns nothing for a blank query", async () => {
    expect(await fetchSearchResults("   ")).toEqual([]);
  });
});

describe("fetchProductPage", () => {
  it("returns an active product with sorted images and JSON-safe dates", async () => {
    const lookup = await fetchProductPage(slugOf("flashlight"));

    expect(lookup.kind).toBe("found");
    if (lookup.kind !== "found") return;
    expect(lookup.page.images.map(({ url }) => url)).toEqual(["/pierwsza.webp", "/druga.webp"]);
    expect(lookup.page.image?.url).toBe("/pierwsza.webp");
    expect(lookup.page).not.toHaveProperty("status");
    expect(JSON.parse(JSON.stringify(lookup.page))).toEqual(lookup.page);
  });

  it("returns related products from the category without paused ones or itself", async () => {
    const lookup = await fetchProductPage(slugOf("flashlight"));

    if (lookup.kind !== "found") throw new Error("Expected a product");
    const slugs = lookup.page.related.map(({ slug }) => slug);
    expect(slugs.length).toBeGreaterThan(0);
    expect(slugs).not.toContain(slugOf("flashlight"));
    expect(slugs).not.toContain(slugOf("paused"));
    expect(slugs).not.toContain(slugOf("draft"));
  });

  it("shows a paused product", async () => {
    expect((await fetchProductPage(slugOf("paused"))).kind).toBe("found");
  });

  it.each(["draft", "hidden"])("hides a %s product", async (key) => {
    expect(await fetchProductPage(slugOf(key))).toEqual({ kind: "missing" });
  });

  it("sends a deleted product to its category", async () => {
    expect(await fetchProductPage(slugOf("deleted"))).toEqual({
      kind: "moved",
      toPath: `/kategoria/${categorySlug}`,
    });
  });

  it("follows the Redirect table for an unknown slug", async () => {
    expect(await fetchProductPage(`${prefix}-old`)).toEqual({
      kind: "moved",
      toPath: `/produkt/${slugOf("flashlight")}`,
    });
  });

  it("reports an unknown slug as missing", async () => {
    expect(await fetchProductPage(`${prefix}-nope`)).toEqual({ kind: "missing" });
  });
});

describe("fetchCategoryPage", () => {
  it("lists only public products and the FAQ", async () => {
    const lookup = await fetchCategoryPage(categorySlug);

    if (lookup.kind !== "found") throw new Error("Expected a category");
    const slugs = lookup.page.products.map(({ slug }) => slug);
    expect(slugs).toContain(slugOf("paused"));
    expect(slugs).not.toContain(slugOf("draft"));
    expect(slugs).not.toContain(slugOf("hidden"));
    expect(slugs).not.toContain(slugOf("deleted"));
    expect(lookup.page.faqs).toEqual([{ question: "Pytanie?", answer: "Odpowiedź" }]);
  });

  it("follows the Redirect table for an unknown slug", async () => {
    expect(await fetchCategoryPage(`${prefix}-old`)).toEqual({
      kind: "moved",
      toPath: `/kategoria/${categorySlug}`,
    });
  });

  it("reports an unknown slug as missing", async () => {
    expect(await fetchCategoryPage(`${prefix}-nope`)).toEqual({ kind: "missing" });
  });
});

describe("fetchCategories", () => {
  it("shows a new category everywhere and keeps the choices of the panel", async () => {
    await db.category.createMany({
      data: [
        { slug: `${prefix}-b`, name: "Beta", sortOrder: 98, showInNav: false },
        { slug: `${prefix}-a`, name: "Alfa", sortOrder: 98, showOnHome: false },
      ],
    });

    const categories = (await fetchCategories()).filter(({ slug }) => slug.startsWith(prefix));

    // The same position twice falls back to the name.
    expect(categories).toMatchObject([
      { name: "Alfa", showInNav: true, showOnHome: false },
      { name: "Beta", showInNav: false, showOnHome: true },
      { slug: categorySlug, showInNav: true, showOnHome: true },
    ]);
  });
});

describe("fetchAllProducts", () => {
  it("lists every public product with its category and price", async () => {
    const products = await fetchAllProducts();
    const slugs = products.map(({ slug }) => slug);

    expect(slugs).toEqual(expect.arrayContaining([slugOf("flashlight"), slugOf("paused")]));
    for (const key of ["draft", "hidden", "deleted"]) {
      expect(slugs).not.toContain(slugOf(key));
    }
    const flashlight = products.find(({ slug }) => slug === slugOf("flashlight"));
    expect(flashlight).toMatchObject({ categorySlug, priceRanges: [{ effectiveGross: 1000 }] });
    expect(JSON.parse(JSON.stringify(products))).toEqual(products);
  });
});

describe("shop-wide data", () => {
  it("lists featured products", async () => {
    const featured = await fetchFeaturedProducts();

    expect(featured.map(({ slug }) => slug)).toContain(slugOf("flashlight"));
    expect(featured.every(({ featured: isFeatured }) => isFeatured)).toBe(true);
  });

  it("lists public products and categories in the sitemap", async () => {
    const entries = await fetchSitemapEntries();
    const paths = entries.map(({ path }) => path);
    const changes = entries.flatMap(({ path, lastModified }) =>
      path.startsWith("/produkt/") && lastModified ? [lastModified] : [],
    );

    expect(entries.find(({ path }) => path === "/sklep")?.lastModified).toBe(changes.sort().at(-1));

    expect(paths).toContain(`/kategoria/${categorySlug}`);
    expect(paths).toContain(`/produkt/${slugOf("paused")}`);
    expect(paths).not.toContain(`/produkt/${slugOf("draft")}`);
    expect(paths).not.toContain(`/produkt/${slugOf("deleted")}`);
  });

  it("lists a legal text and the contact page only once they have something to say", async () => {
    const paths = async () => (await fetchSitemapEntries()).map(({ path }) => path);
    const contact = { key: "contactDetails" };
    const saved = await db.storeSetting.findUnique({ where: contact });
    await db.storeSetting.deleteMany({ where: contact });
    const before = await paths();
    expect(before).toContain("/na-zamowienie");
    expect(before).not.toContain("/kontakt");
    expect(before).not.toContain("/regulamin");

    const { id } = await db.legalDocumentVersion.create({
      data: {
        kind: "TERMS",
        version: `${prefix}-1`,
        content: {
          type: "doc",
          content: [{ type: "paragraph", content: [{ type: "text", text: "Tekst." }] }],
        },
        publishedBy: prefix,
      },
    });
    await db.storeSetting.create({
      data: { ...contact, value: { email: "sklep@example.com", phone: null } },
    });
    try {
      expect(await paths()).toEqual(expect.arrayContaining(["/kontakt", "/regulamin"]));
    } finally {
      await db.legalDocumentVersion.delete({ where: { id } });
      await db.storeSetting.deleteMany({ where: contact });
      if (saved) await db.storeSetting.create({ data: { ...contact, value: saved.value! } });
    }
  });

  it("returns no rating when the setting has an invalid shape", async () => {
    const setting = await db.storeSetting.findUnique({ where: { key: "allegroRating" } });
    await db.storeSetting.upsert({
      where: { key: "allegroRating" },
      update: { value: { score: "bad" } },
      create: { key: "allegroRating", value: { score: "bad" } },
    });

    expect(await fetchAllegroRating()).toBeNull();

    if (setting) {
      await db.storeSetting.update({
        where: { key: "allegroRating" },
        data: { value: setting.value ?? {} },
      });
    } else {
      await db.storeSetting.delete({ where: { key: "allegroRating" } });
    }
  });

  it("finds the lowest active InPost price or nothing", async () => {
    const price = await fetchLowestInpostPrice();

    expect(price === null || Number.isInteger(price)).toBe(true);
  });
});

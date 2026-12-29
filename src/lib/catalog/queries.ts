import { Prisma } from "@/generated/prisma/client";
import { ProductStatus, ShippingCarrier } from "@/generated/prisma/enums";
import { catalogContent } from "@/content/pl/catalog";
import { customOrderContent, legalPages } from "@/content/pl/legal";
import { withdrawalContent } from "@/content/pl/withdrawal";
import { categoryPath, productPath } from "@/lib/catalog/navigation";
import { matchesEveryTerm, splitSearchTerms } from "@/lib/catalog/search";
import { type AllegroRating, allegroRatingKey, allegroRatingSchema } from "@/lib/catalog/settings";
import { db } from "@/lib/db";
import { fetchGuideSitemapEntries } from "@/lib/guide/sitemap";
import { legalKinds, legalTemplates } from "@/lib/legal/documents";
import { fetchLegalDocument } from "@/lib/legal/store";
import { fetchScheduledSales } from "@/lib/pricing/price-store";
import { buildFutureRanges } from "@/lib/pricing/price-timeline";
import { salesOfProduct } from "@/lib/pricing/scheduled-sales";
import { richTextOf } from "@/lib/rich-text/clean";
import { hasContact } from "@/lib/settings/shop-details";
import { fetchShopDetails } from "@/lib/settings/shop-details-store";
import { readSetting } from "@/lib/settings/store-settings";
import {
  dispatchTimeKey,
  dispatchTimeSchema,
  freeShippingThresholdKey,
  freeShippingThresholdSchema,
} from "@/lib/shipping/settings";
import type {
  CatalogProductRecord,
  CategoryPageRecord,
  CategorySummary,
  DeliveryNotice,
  PageLookup,
  ProductPageRecord,
  SitemapEntry,
} from "@/lib/types/catalog";

const relatedProductsLimit = 4;
const searchResultsLimit = 100;

export const publicProduct = { status: ProductStatus.ACTIVE, deletedAt: null };

// The order of the menu and of every list of categories. The name and the id settle equal
// positions, so it never changes between requests.
export const categoryOrder = [
  { sortOrder: "asc" },
  { name: "asc" },
  { id: "asc" },
] satisfies Prisma.CategoryOrderByWithRelationInput[];

export const productSelect = {
  id: true,
  slug: true,
  name: true,
  availability: true,
  leadTimeDays: true,
  salesPaused: true,
  featured: true,
  badge: true,
  createdAt: true,
  category: { select: { slug: true, name: true } },
  images: { orderBy: { sortOrder: "asc" }, select: { url: true, alt: true } },
  priceHistory: {
    select: {
      effectiveGross: true,
      regularGross: true,
      source: true,
      promotionId: true,
      validFrom: true,
      validTo: true,
    },
  },
} satisfies Prisma.ProductSelect;

type ProductRow = Prisma.ProductGetPayload<{ select: typeof productSelect }>;

export function toProductRecord(row: ProductRow): CatalogProductRecord {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    categorySlug: row.category.slug,
    categoryName: row.category.name,
    availability: row.availability,
    leadTimeDays: row.leadTimeDays,
    salesPaused: row.salesPaused,
    featured: row.featured,
    badge: row.badge,
    createdAt: row.createdAt.toISOString(),
    image: row.images[0] ?? null,
    priceRanges: row.priceHistory.map((range) => ({
      ...range,
      validFrom: range.validFrom.toISOString(),
      validTo: range.validTo?.toISOString() ?? null,
    })),
  };
}

export async function findRedirect(fromPath: string): Promise<PageLookup<never>> {
  const redirect = await db.redirect.findUnique({ where: { fromPath } });
  return redirect ? { kind: "moved", toPath: redirect.toPath } : { kind: "missing" };
}

export async function fetchCategories(): Promise<CategorySummary[]> {
  return db.category.findMany({
    orderBy: categoryOrder,
    select: {
      slug: true,
      name: true,
      tileSubtitle: true,
      imageUrl: true,
      showInNav: true,
      showOnHome: true,
    },
  });
}

export async function fetchAllProducts(): Promise<CatalogProductRecord[]> {
  const rows = await db.product.findMany({
    where: publicProduct,
    orderBy: { slug: "asc" },
    select: productSelect,
  });
  return rows.map(toProductRecord);
}

export async function fetchFeaturedProducts(): Promise<CatalogProductRecord[]> {
  const rows = await db.product.findMany({
    where: { ...publicProduct, featured: true },
    orderBy: [{ category: { sortOrder: "asc" } }, { name: "asc" }],
    select: productSelect,
  });
  return rows.map(toProductRecord);
}

export async function fetchCategoryPage(slug: string): Promise<PageLookup<CategoryPageRecord>> {
  const row = await db.category.findUnique({
    where: { slug },
    select: {
      slug: true,
      name: true,
      description: true,
      longDescription: true,
      longDescriptionRich: true,
      imageUrl: true,
      seoTitle: true,
      seoDescription: true,
      faqs: { orderBy: { sortOrder: "asc" }, select: { question: true, answer: true } },
      products: { where: publicProduct, select: productSelect },
    },
  });
  if (!row) {
    return findRedirect(categoryPath(slug));
  }
  const { longDescription, longDescriptionRich, ...category } = row;

  return {
    kind: "found",
    page: {
      ...category,
      longDescription:
        longDescription === null ? null : richTextOf(longDescriptionRich, longDescription),
      products: category.products.map(toProductRecord),
    },
  };
}

const productPageSelect = {
  ...productSelect,
  description: true,
  descriptionRich: true,
  sku: true,
  fitsText: true,
  material: true,
  color: true,
  mounting: true,
  dimensions: true,
  safetyWarnings: true,
  safetyInfo: true,
  weightGrams: true,
  maxQuantityPerOrder: true,
  seoTitle: true,
  seoDescription: true,
  faqs: { orderBy: { sortOrder: "asc" }, select: { question: true, answer: true } },
} satisfies Prisma.ProductSelect;

function toProductPage(
  row: Prisma.ProductGetPayload<{ select: typeof productPageSelect }>,
  related: readonly ProductRow[],
): ProductPageRecord {
  return {
    ...toProductRecord(row),
    description: row.description,
    richDescription: richTextOf(row.descriptionRich, row.description),
    sku: row.sku,
    fitsText: row.fitsText,
    material: row.material,
    color: row.color,
    mounting: row.mounting,
    dimensions: row.dimensions,
    safetyWarnings: row.safetyWarnings,
    safetyInfo: row.safetyInfo,
    weightGrams: row.weightGrams,
    maxQuantityPerOrder: row.maxQuantityPerOrder,
    seoTitle: row.seoTitle,
    seoDescription: row.seoDescription,
    images: row.images,
    faqs: row.faqs,
    related: related.map(toProductRecord),
  };
}

export async function fetchProductPage(slug: string): Promise<PageLookup<ProductPageRecord>> {
  const row = await db.product.findUnique({
    where: { slug },
    select: {
      ...productPageSelect,
      status: true,
      deletedAt: true,
      categoryId: true,
      related: {
        where: { ...publicProduct, salesPaused: false },
        orderBy: { name: "asc" },
        take: relatedProductsLimit,
        select: productSelect,
      },
    },
  });

  if (!row) {
    return findRedirect(productPath(slug));
  }
  if (row.deletedAt) {
    return { kind: "moved", toPath: categoryPath(row.category.slug) };
  }
  if (row.status !== ProductStatus.ACTIVE) {
    return { kind: "missing" };
  }

  const related =
    row.related.length > 0
      ? row.related
      : await db.product.findMany({
          where: {
            ...publicProduct,
            salesPaused: false,
            categoryId: row.categoryId,
            id: { not: row.id },
          },
          orderBy: { name: "asc" },
          take: relatedProductsLimit,
          select: productSelect,
        });

  return { kind: "found", page: toProductPage(row, related) };
}

// A product as its page will show it, also a draft or a hidden one, by its id. Only for the preview
// in the panel, after the admin is checked: never cached and never reached by an address in the shop.
export async function fetchProductPreview(
  id: string,
  now: Date,
): Promise<ProductPageRecord | null> {
  const row = await db.product.findFirst({
    where: { id, deletedAt: null },
    select: {
      ...productPageSelect,
      categoryId: true,
      priceGross: true,
      salePriceGross: true,
      saleStartsAt: true,
      saleEndsAt: true,
    },
  });
  if (!row) return null;
  // A draft has no price history before it is published. These are the prices it would start with.
  const sales = salesOfProduct(await fetchScheduledSales(), {
    productId: id,
    categoryId: row.categoryId,
  });
  const priceHistory =
    row.priceHistory.length > 0 ? row.priceHistory : buildFutureRanges(row, now, sales);
  return toProductPage({ ...row, priceHistory }, []);
}

const searchedColumns = [Prisma.sql`"name"`, Prisma.sql`"description"`];

// Every word has to appear, in any order, so "uchwyt na magazynki" finds
// "Uchwyt magnetyczny na 3 magazynki".
export async function fetchSearchResults(query: string): Promise<CatalogProductRecord[]> {
  const terms = splitSearchTerms(query);
  if (terms.length === 0) {
    return [];
  }

  const matches = await db.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "Product"
    WHERE "status" = 'ACTIVE' AND "deletedAt" IS NULL AND ${matchesEveryTerm(searchedColumns, terms)}
    ORDER BY "name"
    LIMIT ${searchResultsLimit}
  `;

  const rows = await db.product.findMany({
    where: { id: { in: matches.map(({ id }) => id) } },
    orderBy: { name: "asc" },
    select: productSelect,
  });
  return rows.map(toProductRecord);
}

export async function fetchAllegroRating(): Promise<AllegroRating | null> {
  return readSetting(allegroRatingKey, allegroRatingSchema);
}

// What the bar above the header says about delivery.
export async function fetchDeliveryNotice(): Promise<DeliveryNotice> {
  const [freeShippingThresholdGross, dispatchTime] = await Promise.all([
    readSetting(freeShippingThresholdKey, freeShippingThresholdSchema),
    readSetting(dispatchTimeKey, dispatchTimeSchema),
  ]);
  return { freeShippingThresholdGross, dispatchTime };
}

export async function fetchLowestInpostPrice(): Promise<number | null> {
  const { _min } = await db.shippingMethod.aggregate({
    where: {
      active: true,
      carrier: { in: [ShippingCarrier.INPOST_LOCKER, ShippingCarrier.INPOST_COURIER] },
    },
    _min: { priceGross: true },
  });
  return _min.priceGross;
}

// The pages with a text of their own: a legal text once it is published, the contact page once it
// says how to reach the shop.
async function fetchContentPages(): Promise<SitemapEntry[]> {
  const legal = await Promise.all(
    legalKinds.map(async (kind) => ({
      path: legalTemplates[kind].path,
      lastModified: (await fetchLegalDocument(kind))?.publishedAt ?? null,
    })),
  );
  const { contact } = await fetchShopDetails();
  return [
    { path: customOrderContent.path, lastModified: null },
    { path: withdrawalContent.path, lastModified: null },
    ...(hasContact(contact) ? [{ path: legalPages.contact.path, lastModified: null }] : []),
    ...legal.filter(({ lastModified }) => lastModified !== null),
  ];
}

export async function fetchSitemapEntries(): Promise<SitemapEntry[]> {
  const categories = await db.category.findMany({
    orderBy: categoryOrder,
    select: {
      slug: true,
      updatedAt: true,
      products: {
        where: publicProduct,
        orderBy: { updatedAt: "desc" },
        take: 1,
        select: { updatedAt: true },
      },
    },
  });
  const products = await db.product.findMany({
    where: publicProduct,
    orderBy: { slug: "asc" },
    select: { slug: true, updatedAt: true },
  });

  // The day of the latest change among all products, for the page that lists them all.
  const latestChange = products.reduce<Date | null>(
    (latest, { updatedAt }) => (latest && latest > updatedAt ? latest : updatedAt),
    null,
  );

  return [
    {
      path: catalogContent.allProducts.path,
      lastModified: latestChange?.toISOString() ?? null,
    },
    // The page changes with the category itself and with its products.
    ...categories.map(({ slug, updatedAt, products: [latest] }) => ({
      path: categoryPath(slug),
      lastModified: (latest && latest.updatedAt > updatedAt
        ? latest.updatedAt
        : updatedAt
      ).toISOString(),
    })),
    ...products.map(({ slug, updatedAt }) => ({
      path: productPath(slug),
      lastModified: updatedAt.toISOString(),
    })),
    ...(await fetchGuideSitemapEntries()),
    ...(await fetchContentPages()),
  ];
}

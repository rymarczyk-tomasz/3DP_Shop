import { Prisma } from "@/generated/prisma/client";
import { ProductStatus, ShippingCarrier } from "@/generated/prisma/enums";
import { catalogContent } from "@/content/pl/catalog";
import { categoryPath } from "@/lib/catalog/navigation";
import { escapeLikePattern, splitSearchTerms } from "@/lib/catalog/search";
import { type AllegroRating, allegroRatingKey, allegroRatingSchema } from "@/lib/catalog/settings";
import { db } from "@/lib/db";
import type {
  CatalogProductRecord,
  CategoryPageRecord,
  CategorySummary,
  PageLookup,
  ProductPageRecord,
  SitemapEntry,
} from "@/lib/types/catalog";

const relatedProductsLimit = 4;
const searchResultsLimit = 100;

const publicProduct = { status: ProductStatus.ACTIVE, deletedAt: null };

// The name settles equal positions, so the menu never changes its order between requests.
const categoryOrder = [
  { sortOrder: "asc" },
  { name: "asc" },
] satisfies Prisma.CategoryOrderByWithRelationInput[];

const productSelect = {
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

function toProductRecord(row: ProductRow): CatalogProductRecord {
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

async function findRedirect(fromPath: string): Promise<PageLookup<never>> {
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
  const category = await db.category.findUnique({
    where: { slug },
    select: {
      slug: true,
      name: true,
      description: true,
      longDescription: true,
      seoTitle: true,
      seoDescription: true,
      faqs: { orderBy: { sortOrder: "asc" }, select: { question: true, answer: true } },
      products: { where: publicProduct, select: productSelect },
    },
  });
  if (!category) {
    return findRedirect(categoryPath(slug));
  }

  return {
    kind: "found",
    page: { ...category, products: category.products.map(toProductRecord) },
  };
}

export async function fetchProductPage(slug: string): Promise<PageLookup<ProductPageRecord>> {
  const row = await db.product.findUnique({
    where: { slug },
    select: {
      ...productSelect,
      status: true,
      deletedAt: true,
      categoryId: true,
      description: true,
      sku: true,
      fitsText: true,
      material: true,
      color: true,
      mounting: true,
      dimensions: true,
      weightGrams: true,
      maxQuantityPerOrder: true,
      seoTitle: true,
      seoDescription: true,
      faqs: { orderBy: { sortOrder: "asc" }, select: { question: true, answer: true } },
      related: {
        where: { ...publicProduct, salesPaused: false },
        orderBy: { name: "asc" },
        take: relatedProductsLimit,
        select: productSelect,
      },
    },
  });

  if (!row) {
    return findRedirect(`/produkt/${slug}`);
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

  return {
    kind: "found",
    page: {
      ...toProductRecord(row),
      description: row.description,
      sku: row.sku,
      fitsText: row.fitsText,
      material: row.material,
      color: row.color,
      mounting: row.mounting,
      dimensions: row.dimensions,
      weightGrams: row.weightGrams,
      maxQuantityPerOrder: row.maxQuantityPerOrder,
      seoTitle: row.seoTitle,
      seoDescription: row.seoDescription,
      images: row.images,
      faqs: row.faqs,
      related: related.map(toProductRecord),
    },
  };
}

// Every word has to appear, in any order, so "uchwyt na magazynki" finds
// "Uchwyt magnetyczny na 3 magazynki".
export async function fetchSearchResults(query: string): Promise<CatalogProductRecord[]> {
  const terms = splitSearchTerms(query);
  if (terms.length === 0) {
    return [];
  }

  const conditions = terms.map((term) => {
    const pattern = `%${escapeLikePattern(term)}%`;
    return Prisma.sql`(
      unaccent(lower("name")) ILIKE unaccent(lower(${pattern}::text)) ESCAPE '\\'
      OR unaccent(lower("description")) ILIKE unaccent(lower(${pattern}::text)) ESCAPE '\\'
    )`;
  });

  const matches = await db.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "Product"
    WHERE "status" = 'ACTIVE' AND "deletedAt" IS NULL AND ${Prisma.join(conditions, " AND ")}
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
  const setting = await db.storeSetting.findUnique({ where: { key: allegroRatingKey } });
  const rating = allegroRatingSchema.safeParse(setting?.value);
  return rating.success ? rating.data : null;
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

export async function fetchSitemapEntries(): Promise<SitemapEntry[]> {
  const categories = await db.category.findMany({
    orderBy: categoryOrder,
    select: {
      slug: true,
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
    ...categories.map(({ slug, products: [latest] }) => ({
      path: categoryPath(slug),
      lastModified: latest?.updatedAt.toISOString() ?? null,
    })),
    ...products.map(({ slug, updatedAt }) => ({
      path: `/produkt/${slug}`,
      lastModified: updatedAt.toISOString(),
    })),
  ];
}

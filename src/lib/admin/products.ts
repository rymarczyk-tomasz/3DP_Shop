import { Prisma } from "@/generated/prisma/client";
import { ProductAvailability, ProductStatus } from "@/generated/prisma/enums";
import { categoryOrder } from "@/lib/catalog/queries";
import { matchesEveryTerm, splitSearchTerms } from "@/lib/catalog/search";
import { db } from "@/lib/db";
import type { ProductChoice } from "@/lib/types/admin";
import type {
  AdminCategoryOption,
  AdminProductFilter,
  AdminProductList,
  AdminProductRow,
  ProductStockFilter,
  ProductVisibilityFilter,
} from "@/lib/types/admin-products";

export const adminProductsPageSize = 25;

const stockWhere: Record<ProductStockFilter, Prisma.ProductWhereInput> = {
  ready: { availability: ProductAvailability.READY },
  made_to_order: { availability: ProductAvailability.MADE_TO_ORDER },
  paused: { salesPaused: true },
};

const visibilityWhere: Record<ProductVisibilityFilter, Prisma.ProductWhereInput> = {
  visible: { deletedAt: null, status: ProductStatus.ACTIVE },
  draft: { deletedAt: null, status: ProductStatus.DRAFT },
  hidden: { deletedAt: null, status: ProductStatus.HIDDEN },
  deleted: { deletedAt: { not: null } },
};

const searchedColumns = [Prisma.sql`"name"`, Prisma.sql`"sku"`];

async function findByPhrase(phrase: string): Promise<string[]> {
  const terms = splitSearchTerms(phrase);
  if (terms.length === 0) return [];
  const rows = await db.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "Product" WHERE ${matchesEveryTerm(searchedColumns, terms)}`;
  return rows.map(({ id }) => id);
}

// One page of the list. A page past the end shows the last one.
export async function listAdminProducts(
  { phrase, categorySlug, stock, visibility, page }: AdminProductFilter & { page: number },
  now = new Date(),
): Promise<AdminProductList> {
  const where: Prisma.ProductWhereInput = {
    ...(visibility ? visibilityWhere[visibility] : { deletedAt: null }),
    ...(stock ? stockWhere[stock] : {}),
    ...(categorySlug ? { category: { slug: categorySlug } } : {}),
    ...(phrase ? { id: { in: await findByPhrase(phrase) } } : {}),
  };
  const total = await db.product.count({ where });
  const totalPages = Math.max(Math.ceil(total / adminProductsPageSize), 1);
  const current = Math.min(page, totalPages);
  const products = await db.product.findMany({
    where,
    // The id breaks a tie of two equal names, so no page skips a row.
    orderBy: [{ name: "asc" }, { id: "asc" }],
    skip: (current - 1) * adminProductsPageSize,
    take: adminProductsPageSize,
    select: {
      id: true,
      name: true,
      sku: true,
      status: true,
      deletedAt: true,
      availability: true,
      leadTimeDays: true,
      salesPaused: true,
      priceGross: true,
      category: { select: { name: true } },
      images: { orderBy: { sortOrder: "asc" }, take: 1, select: { url: true, alt: true } },
      // The range running now. A product never shown in the shop has none.
      priceHistory: {
        where: { validFrom: { lte: now }, OR: [{ validTo: null }, { validTo: { gt: now } }] },
        take: 1,
        select: { effectiveGross: true, regularGross: true },
      },
    },
  });

  return {
    page: current,
    totalPages,
    total,
    products: products.map(
      ({ deletedAt, category, images, priceHistory: [price], priceGross, ...product }) =>
        ({
          ...product,
          deleted: deletedAt !== null,
          categoryName: category.name,
          image: images[0] ?? null,
          priceGross: price?.effectiveGross ?? priceGross,
          regularPriceGross:
            price && price.effectiveGross < price.regularGross ? price.regularGross : null,
        }) satisfies AdminProductRow,
    ),
  };
}

export function listAdminCategories(): Promise<AdminCategoryOption[]> {
  return db.category.findMany({
    orderBy: categoryOrder,
    select: { slug: true, name: true },
  });
}

// Products of the past are offered only where they are already chosen.
export async function listProductChoices(chosen: readonly string[] = []): Promise<ProductChoice[]> {
  const products = await db.product.findMany({
    where: { OR: [{ deletedAt: null }, { id: { in: [...chosen] } }] },
    orderBy: [{ name: "asc" }, { id: "asc" }],
    select: { id: true, name: true, deletedAt: true },
  });
  return products.map(({ id, name, deletedAt }) => ({ id, name, deleted: deletedAt !== null }));
}

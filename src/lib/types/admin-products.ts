import type { ProductAvailability, ProductStatus } from "@/generated/prisma/enums";
import type { AdminActionResult } from "@/lib/types/admin";
import type { CatalogImage } from "@/lib/types/catalog";

export type ProductStockFilter = "ready" | "made_to_order" | "paused";
export type ProductVisibilityFilter = "visible" | "draft" | "hidden" | "deleted";

export type AdminProductFilter = {
  phrase?: string;
  categorySlug?: string;
  stock?: ProductStockFilter;
  visibility?: ProductVisibilityFilter;
  page?: number;
};

export type AdminProductRow = {
  id: string;
  name: string;
  sku: string;
  categoryName: string;
  image: CatalogImage | null;
  status: ProductStatus;
  deleted: boolean;
  availability: ProductAvailability;
  leadTimeDays: number | null;
  salesPaused: boolean;
  priceGross: number;
  // Set while a promotion runs.
  regularPriceGross: number | null;
};

export type AdminProductList = {
  products: AdminProductRow[];
  page: number;
  totalPages: number;
  total: number;
};

export type AdminCategoryOption = { slug: string; name: string };

export const productActionRefusals = [
  "not_found",
  "product_deleted",
  "lead_time_required",
  // Only from the form.
  "product_changed",
  "slug_taken",
  "slug_deleted",
  "slug_redirected",
  "sku_taken",
  "sku_deleted",
  "sale_ended",
  "category_missing",
  "photo_missing",
] as const;
export type ProductActionRefusal = (typeof productActionRefusals)[number];

export type ProductActionResult<T = null> = Promise<AdminActionResult<T, ProductActionRefusal>>;

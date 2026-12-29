import type { ProductAvailability, ProductBadge } from "@/generated/prisma/enums";
import type { ProductBadgeKind } from "@/lib/types/badges";
import type { PriceRange, ResolvedPrice } from "@/lib/types/pricing";
import type { RichText } from "@/lib/types/rich-text";

export type CatalogImage = { url: string; alt: string };

export type FaqEntry = { question: string; answer: string };

// Records stay JSON-safe because unstable_cache returns dates as strings on a cache hit.
export type PriceRangeRecord = Omit<PriceRange, "validFrom" | "validTo"> & {
  validFrom: string;
  validTo: string | null;
};

export type CatalogProductRecord = {
  id: string;
  slug: string;
  name: string;
  categorySlug: string;
  categoryName: string;
  availability: ProductAvailability;
  leadTimeDays: number | null;
  salesPaused: boolean;
  featured: boolean;
  badge: ProductBadge | null;
  createdAt: string;
  image: CatalogImage | null;
  priceRanges: PriceRangeRecord[];
};

export type ProductPageRecord = CatalogProductRecord & {
  // The text alone, for the metadata and JSON-LD.
  description: string;
  richDescription: RichText;
  sku: string;
  fitsText: string | null;
  material: string | null;
  color: string | null;
  mounting: string | null;
  dimensions: string | null;
  safetyWarnings: string | null;
  safetyInfo: string | null;
  weightGrams: number | null;
  maxQuantityPerOrder: number;
  seoTitle: string | null;
  seoDescription: string | null;
  images: CatalogImage[];
  faqs: FaqEntry[];
  related: CatalogProductRecord[];
};

// The bar above the header. A null part is left out.
export type DeliveryNotice = {
  freeShippingThresholdGross: number | null;
  dispatchTime: string | null;
};

export type CategorySummary = {
  slug: string;
  name: string;
  tileSubtitle: string | null;
  imageUrl: string | null;
  showInNav: boolean;
  showOnHome: boolean;
};

export type NavLink = { label: string; href: string };

export type CategoryPageRecord = {
  slug: string;
  name: string;
  description: string | null;
  longDescription: RichText | null;
  imageUrl: string | null;
  seoTitle: string | null;
  seoDescription: string | null;
  faqs: FaqEntry[];
  products: CatalogProductRecord[];
};

export type PageLookup<T> =
  { kind: "found"; page: T } | { kind: "moved"; toPath: string } | { kind: "missing" };

export type CatalogProduct = Omit<CatalogProductRecord, "priceRanges"> & {
  price: ResolvedPrice;
  badgeKind: ProductBadgeKind | null;
  dispatchDays: number;
};

export type SitemapEntry = { path: string; lastModified: string | null };

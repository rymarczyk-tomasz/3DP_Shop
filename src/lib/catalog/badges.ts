import { ProductAvailability, type ProductBadge } from "@/generated/prisma/enums";
import type { ProductBadgeKind } from "@/lib/types/badges";

type BadgeInput = {
  salesPaused: boolean;
  isReduced: boolean;
  availability: ProductAvailability;
  badge: ProductBadge | null;
};

// A card shows one badge, in the order set by docs/DESIGN.md.
export function getProductBadge(product: BadgeInput): ProductBadgeKind | null {
  if (product.salesPaused) return "UNAVAILABLE";
  if (product.isReduced) return "SALE";
  if (product.availability === ProductAvailability.MADE_TO_ORDER) return "MADE_TO_ORDER";
  return product.badge;
}

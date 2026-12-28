import type { PriceSource } from "@/generated/prisma/enums";
import type { DiscountScope } from "@/lib/pricing/promotion-config";

export type PriceRange = {
  effectiveGross: number;
  regularGross: number;
  source: PriceSource;
  promotionId: string | null;
  validFrom: Date;
  // null means an open range.
  validTo: Date | null;
};

export type StoredPriceRange = PriceRange & { id: string };

export type ProductPricing = {
  priceGross: number;
  salePriceGross: number | null;
  saleStartsAt: Date | null;
  saleEndsAt: Date | null;
};

// An AutoPromotion of the kind SCHEDULED_SALE that is switched on.
export type ScheduledSale = {
  id: string;
  name: string;
  percent: number;
  // null means the whole shop.
  scope: DiscountScope | null;
  startsAt: Date | null;
  endsAt: Date | null;
};

export type ResolvedPrice = {
  gross: number;
  regularGross: number;
  isReduced: boolean;
  // Set only for a reduced price, the one case where the Omnibus notice is shown.
  lowestPrice30dGross: number | null;
  // End of the current reduced price, used for priceValidUntil.
  reducedUntil: Date | null;
};

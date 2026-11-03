import type { DiscountType, ProductAvailability } from "@/generated/prisma/enums";
import type { CatalogImage } from "@/lib/types/catalog";

// One cart line with the product data the totals need. Prices are effective gross prices.
export type CartLineInput = {
  productId: string;
  categoryId: string;
  slug: string;
  name: string;
  image: CatalogImage | null;
  quantity: number;
  unitGross: number;
  regularUnitGross: number;
  // A product sale or scheduled sale. Discount codes skip these lines.
  isReduced: boolean;
  vatRate: number;
  availability: ProductAvailability;
  dispatchDays: number;
  salesPaused: boolean;
  maxQuantityPerOrder: number;
};

export type DiscountCodeRecord = {
  code: string;
  type: DiscountType;
  // Percent for PERCENT, grosze for AMOUNT, unused for FREE_SHIPPING.
  value: number;
  minCartGross: number | null;
  maxUses: number | null;
  usedCount: number;
  startsAt: Date | null;
  endsAt: Date | null;
  active: boolean;
  scope: unknown;
};

export type DiscountRejection =
  | "unknown"
  | "inactive"
  | "not_started"
  | "expired"
  | "used_up"
  | "below_minimum"
  | "no_eligible_items";

export type PricedCartLine = CartLineInput & { lineGross: number };

// Extra cart promotions, such as the bundle discount from stage 12, plug in here.
export type CartPromotion = {
  id: string;
  apply(lines: readonly PricedCartLine[]): readonly { productId: string; discountGross: number }[];
};

export type CartLineTotal = PricedCartLine & {
  promotionDiscountGross: number;
  codeDiscountGross: number;
  lineDiscountGross: number;
  lineTotalGross: number;
  // A price reduction or a cart promotion applies, so a discount code does not.
  inPromotion: boolean;
  overLimit: boolean;
};

export type AppliedDiscount =
  | { status: "applied"; code: string; type: DiscountType; amountGross: number }
  | { status: "rejected"; code: string; reason: DiscountRejection; minCartGross: number | null };

export type FreeShippingProgress = {
  thresholdGross: number;
  missingGross: number;
  qualifies: boolean;
};

export type CheckoutBlocker = "empty" | "sales_paused" | "over_limit";

export type CartTotals = {
  lines: CartLineTotal[];
  itemCount: number;
  itemsGross: number;
  promotionDiscountGross: number;
  codeDiscountGross: number;
  discountGross: number;
  totalGross: number;
  discount: AppliedDiscount | null;
  freeShippingByCode: boolean;
  // null when the shop has no free shipping threshold.
  freeShipping: FreeShippingProgress | null;
  dispatchDays: number | null;
  checkoutBlockers: CheckoutBlocker[];
};

export type CartErrorCode =
  | "empty_cart"
  | "invalid_input"
  | "not_found"
  | "sales_paused"
  | "quantity_limit"
  | "rate_limited"
  | "server_error";

export type CartActionResult =
  { ok: true; itemCount: number } | { ok: false; error: CartErrorCode; maxQuantity?: number };

export type DiscountActionResult =
  | CartActionResult
  | { ok: false; error: "rejected"; reason: DiscountRejection; minCartGross: number | null };

import { multiplyGrosze } from "@/lib/money";
import { allocateDiscount } from "@/lib/pricing/allocate-discount";
import { evaluateDiscountCode } from "@/lib/pricing/discount-codes";
import type {
  AppliedDiscount,
  AppliedPromotion,
  CartLineInput,
  CartLineTotal,
  CartPromotion,
  CartTotals,
  CheckoutBlocker,
  DiscountCodeRecord,
  FreeShippingProgress,
  PricedCartLine,
} from "@/lib/types/cart";

export type CartDiscountInput = {
  code: string;
  // null when the stored code no longer exists.
  record: DiscountCodeRecord | null;
};

export type CalculateCartInput = {
  lines: readonly CartLineInput[];
  discount: CartDiscountInput | null;
  freeShippingThresholdGross: number | null;
  now: Date;
  promotions?: readonly CartPromotion[];
};

function applyPromotions(
  lines: readonly PricedCartLine[],
  promotions: readonly CartPromotion[],
): { discounts: Map<string, number>; usedUnits: Map<string, number>; applied: AppliedPromotion[] } {
  const discounts = new Map(lines.map((line) => [line.productId, 0]));
  const lineGross = new Map(lines.map((line) => [line.productId, line.lineGross]));
  const usedUnits = new Map<string, number>();
  const applied: AppliedPromotion[] = [];

  for (const promotion of promotions) {
    let amountGross = 0;
    const promotable = lines.map((line) => ({
      ...line,
      unitsInPromotion: usedUnits.get(line.productId) ?? 0,
    }));
    for (const { productId, discountGross, units = 0 } of promotion.apply(promotable)) {
      const current = discounts.get(productId);
      if (current === undefined) continue;
      // Promotions never take a line below zero.
      const room = (lineGross.get(productId) ?? 0) - current;
      const share = Math.min(Math.max(discountGross, 0), room);
      discounts.set(productId, current + share);
      usedUnits.set(productId, (usedUnits.get(productId) ?? 0) + units);
      amountGross += share;
    }
    if (amountGross > 0) {
      applied.push({ id: promotion.id, name: promotion.name, amountGross });
    }
  }
  return { discounts, usedUnits, applied };
}

function freeShippingProgress(
  thresholdGross: number | null,
  amountGross: number,
): FreeShippingProgress | null {
  if (thresholdGross === null) {
    return null;
  }
  return {
    thresholdGross,
    missingGross: Math.max(thresholdGross - amountGross, 0),
    qualifies: amountGross >= thresholdGross,
  };
}

// Single source of cart and order totals. Prices come in as effective prices, so this function
// only applies cart promotions and the discount code.
export function calculateCart({
  lines,
  discount,
  freeShippingThresholdGross,
  now,
  promotions = [],
}: CalculateCartInput): CartTotals {
  const priced: PricedCartLine[] = lines.map((line) => ({
    ...line,
    lineGross: multiplyGrosze(line.unitGross, line.quantity),
  }));

  const {
    discounts: promotionDiscounts,
    usedUnits,
    applied: appliedPromotions,
  } = applyPromotions(priced, promotions);
  const afterPromotions = priced.map((line) => {
    const promotionDiscountGross = promotionDiscounts.get(line.productId) ?? 0;
    return {
      line,
      promotionDiscountGross,
      amountGross: line.lineGross - promotionDiscountGross,
      // A cheap product can be a part of a bundle and get none of its groszy.
      inPromotion:
        line.isReduced || promotionDiscountGross > 0 || (usedUnits.get(line.productId) ?? 0) > 0,
    };
  });

  let applied: AppliedDiscount | null = null;
  let freeShippingByCode = false;
  let codeDiscounts = new Map<string, number>();

  if (discount) {
    const { record } = discount;
    const evaluation = record
      ? evaluateDiscountCode(
          record,
          afterPromotions.map(({ line, amountGross, inPromotion }) => ({
            productId: line.productId,
            categoryId: line.categoryId,
            amountGross,
            inPromotion,
          })),
          now,
        )
      : ({ ok: false, reason: "unknown" } as const);

    if (evaluation.ok && record) {
      const eligible = new Set(evaluation.eligibleProductIds);
      codeDiscounts = allocateDiscount(
        evaluation.amountGross,
        afterPromotions
          .filter(({ line }) => eligible.has(line.productId))
          .map(({ line, amountGross }) => ({ id: line.productId, amountGross })),
      );
      freeShippingByCode = evaluation.freeShipping;
      applied = {
        status: "applied",
        code: discount.code,
        type: record.type,
        amountGross: evaluation.amountGross,
      };
    } else if (!evaluation.ok) {
      applied = {
        status: "rejected",
        code: discount.code,
        reason: evaluation.reason,
        minCartGross: record?.minCartGross ?? null,
      };
    }
  }

  const totals: CartLineTotal[] = afterPromotions.map(
    ({ line, promotionDiscountGross, amountGross, inPromotion }) => {
      const codeDiscountGross = codeDiscounts.get(line.productId) ?? 0;
      return {
        ...line,
        promotionDiscountGross,
        codeDiscountGross,
        lineDiscountGross: promotionDiscountGross + codeDiscountGross,
        lineTotalGross: amountGross - codeDiscountGross,
        inPromotion,
        overLimit: line.quantity > line.maxQuantityPerOrder,
      };
    },
  );

  const sum = (pick: (line: CartLineTotal) => number) =>
    totals.reduce((total, line) => total + pick(line), 0);
  const itemsGross = sum((line) => line.lineGross);
  const promotionDiscountGross = sum((line) => line.promotionDiscountGross);
  const codeDiscountGross = sum((line) => line.codeDiscountGross);
  const discountGross = promotionDiscountGross + codeDiscountGross;
  const totalGross = itemsGross - discountGross;

  const buyable = totals.filter((line) => !line.salesPaused);
  const checkoutBlockers: CheckoutBlocker[] = [];
  if (totals.length === 0) checkoutBlockers.push("empty");
  if (totals.some((line) => line.salesPaused)) checkoutBlockers.push("sales_paused");
  if (totals.some((line) => line.overLimit)) checkoutBlockers.push("over_limit");

  return {
    lines: totals,
    itemCount: sum((line) => line.quantity),
    itemsGross,
    promotionDiscountGross,
    promotions: appliedPromotions,
    codeDiscountGross,
    discountGross,
    totalGross,
    discount: applied,
    freeShippingByCode,
    // The threshold counts after discounts (docs/ARCHITECTURE.md, section 4).
    freeShipping: freeShippingProgress(freeShippingThresholdGross, totalGross),
    dispatchDays: buyable.length > 0 ? Math.max(...buyable.map((line) => line.dispatchDays)) : null,
    checkoutBlockers,
  };
}

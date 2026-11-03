import { z } from "zod";
import { DiscountType } from "@/generated/prisma/enums";
import { percentOfGrosze } from "@/lib/money";
import type { DiscountCodeRecord, DiscountRejection } from "@/lib/types/cart";

// DiscountCode.scope: null means the whole shop. Both lists given means either one matches.
export const discountScopeSchema = z
  .object({
    productIds: z.array(z.string().min(1)).optional(),
    categoryIds: z.array(z.string().min(1)).optional(),
  })
  .strict();

export type DiscountScope = z.infer<typeof discountScopeSchema>;

export type DiscountCandidateLine = {
  productId: string;
  categoryId: string;
  // After cart promotions, before the code.
  amountGross: number;
  inPromotion: boolean;
};

export type DiscountEvaluation =
  | {
      ok: true;
      amountGross: number;
      freeShipping: boolean;
      // Lines the code reduces. Empty for FREE_SHIPPING.
      eligibleProductIds: string[];
    }
  | { ok: false; reason: DiscountRejection };

export function normalizeDiscountCode(code: string): string {
  return code.trim().toUpperCase();
}

function parseScope(scope: unknown): DiscountScope | null | "invalid" {
  if (scope === null || scope === undefined) {
    return null;
  }
  const parsed = discountScopeSchema.safeParse(scope);
  return parsed.success ? parsed.data : "invalid";
}

function inScope(line: DiscountCandidateLine, scope: DiscountScope | null): boolean {
  if (!scope || (!scope.productIds && !scope.categoryIds)) {
    return true;
  }
  return Boolean(
    scope.productIds?.includes(line.productId) || scope.categoryIds?.includes(line.categoryId),
  );
}

// Checks one code against the cart. Per-customer limits and firstOrderOnly need the customer's
// e-mail, so createOrder checks them at checkout.
export function evaluateDiscountCode(
  code: DiscountCodeRecord,
  lines: readonly DiscountCandidateLine[],
  now: Date,
): DiscountEvaluation {
  const scope = parseScope(code.scope);
  if (!code.active || scope === "invalid") {
    return { ok: false, reason: "inactive" };
  }
  if (code.startsAt && code.startsAt > now) {
    return { ok: false, reason: "not_started" };
  }
  if (code.endsAt && code.endsAt <= now) {
    return { ok: false, reason: "expired" };
  }
  if (code.maxUses !== null && code.usedCount >= code.maxUses) {
    return { ok: false, reason: "used_up" };
  }

  const cartGross = lines.reduce((total, line) => total + line.amountGross, 0);
  if (code.minCartGross !== null && cartGross < code.minCartGross) {
    return { ok: false, reason: "below_minimum" };
  }

  if (code.type === DiscountType.FREE_SHIPPING) {
    return { ok: true, amountGross: 0, freeShipping: true, eligibleProductIds: [] };
  }

  const eligible = lines.filter((line) => !line.inPromotion && inScope(line, scope));
  const eligibleGross = eligible.reduce((total, line) => total + line.amountGross, 0);
  if (eligibleGross === 0) {
    return { ok: false, reason: "no_eligible_items" };
  }

  const value = Math.max(code.value, 0);
  const amountGross =
    code.type === DiscountType.PERCENT
      ? percentOfGrosze(eligibleGross, Math.min(value, 100))
      : Math.min(value, eligibleGross);

  return {
    ok: true,
    amountGross,
    freeShipping: false,
    eligibleProductIds: eligible.map((line) => line.productId),
  };
}

import type { Prisma } from "@/generated/prisma/client";
import { AdminActionError } from "@/lib/admin/action";
import type { DateRange } from "@/lib/pricing/day-range";
import type { DiscountScope } from "@/lib/pricing/promotion-config";
import type { PromotionActionRefusal } from "@/lib/types/admin-promotions";

// What saving a discount code and saving an automatic promotion have in common.

type Tx = Prisma.TransactionClient;

export function refusePromotion(code: PromotionActionRefusal): never {
  throw new AdminActionError(code);
}

// `version` is the savedAt on the admin's screen. When someone saved the row since then, the change
// is refused, so two tabs never overwrite each other in silence.
export function checkVersion(
  { savedAt }: { savedAt: Date },
  version: string,
  refusal: "promotion_changed" | "deletion_outdated",
): void {
  if (savedAt.getTime() !== Date.parse(version)) refusePromotion(refusal);
}

// Never the same as before, also for two saves within one millisecond.
export const nextVersion = ({ savedAt }: { savedAt: Date }) =>
  new Date(Math.max(Date.now(), savedAt.getTime() + 1));

export async function checkScope(tx: Tx, scope: DiscountScope | null): Promise<void> {
  const categoryIds = scope?.categoryIds ?? [];
  const productIds = scope?.productIds ?? [];
  const categories = await tx.category.count({ where: { id: { in: categoryIds } } });
  const products = await tx.product.count({ where: { id: { in: productIds } } });
  if (categories !== categoryIds.length || products !== productIds.length) {
    refusePromotion("scope_missing");
  }
}

export const auditDates = ({ startsAt, endsAt }: DateRange) => ({
  startsAt: startsAt?.toISOString() ?? null,
  endsAt: endsAt?.toISOString() ?? null,
});

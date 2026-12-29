import type { AutoPromotion, Prisma } from "@/generated/prisma/client";
import { ProductStatus, PromotionKind } from "@/generated/prisma/enums";
import { recordAudit, type AuditActor } from "@/lib/admin/audit";
import {
  auditDates,
  checkScope,
  checkVersion,
  nextVersion,
  refusePromotion,
} from "@/lib/admin/promotion-changes";
import { db } from "@/lib/db";
import { noDates, toDateRange, type DateRange } from "@/lib/pricing/day-range";
import { lockPromotionsForChange, rebuildLockedTimelines } from "@/lib/pricing/price-store";
import {
  inScope,
  scheduledSaleConfigSchema,
  type BundleConfig,
  type DiscountScope,
} from "@/lib/pricing/promotion-config";
import type { PromotionFormData } from "@/lib/validation/promotion-forms";

// Scheduled sales and bundles. A scheduled sale changes prices, so its save also writes the price
// history of every product it covers, in the same transaction.

type Tx = Prisma.TransactionClient;

// A sale of the whole shop writes the history of every product.
const transactionOptions = { maxWait: 10_000, timeout: 60_000 };

const columnsOf = (data: PromotionFormData, saved: DateRange) => ({
  name: data.name,
  config: data.config satisfies Prisma.InputJsonValue,
  ...toDateRange(data.days, saved),
  active: data.active,
});

const auditView = (promotion: AutoPromotion): Prisma.InputJsonObject => ({
  name: promotion.name,
  kind: promotion.kind,
  config: promotion.config as Prisma.InputJsonValue,
  ...auditDates(promotion),
  active: promotion.active,
});

const scopeOfBundle = ({ parts }: BundleConfig): DiscountScope => ({
  categoryIds: parts.filter(({ kind }) => kind === "category").map(({ id }) => id),
  productIds: parts.filter(({ kind }) => kind === "product").map(({ id }) => id),
});

async function checkConfig(tx: Tx, data: PromotionFormData): Promise<void> {
  await checkScope(
    tx,
    data.kind === PromotionKind.BUNDLE ? scopeOfBundle(data.config) : data.config.scope,
  );
}

async function findPromotion(tx: Tx, id: string): Promise<AutoPromotion> {
  return (await tx.autoPromotion.findUnique({ where: { id } })) ?? refusePromotion("not_found");
}

// Works out the prices again for everything the sale covers, before and after its change. Hidden
// and deleted products too: their history goes on until they come back.
async function rebuildPrices(tx: Tx, ...versions: AutoPromotion[]): Promise<void> {
  const sales = versions.filter(({ kind }) => kind === PromotionKind.SCHEDULED_SALE);
  if (sales.length === 0) return;
  const scopes = sales.flatMap(({ config }) => {
    const parsed = scheduledSaleConfigSchema.safeParse(config);
    return parsed.success ? [parsed.data.scope] : [];
  });
  // Also what the sale lowers now, in case its settings can no longer be read.
  const lowered = await tx.priceHistory.findMany({
    where: {
      promotionId: { in: sales.map(({ id }) => id) },
      OR: [{ validTo: null }, { validTo: { gt: new Date() } }],
    },
    select: { productId: true },
    distinct: ["productId"],
  });
  const loweredIds = new Set(lowered.map(({ productId }) => productId));
  // The price of a product nobody has seen yet has no history (startPriceHistory()).
  const published = await tx.product.findMany({
    where: { OR: [{ publishedAt: { not: null } }, { status: ProductStatus.ACTIVE }] },
    select: { id: true, categoryId: true },
  });
  const productIds = published
    .filter(
      ({ id: productId, categoryId }) =>
        loweredIds.has(productId) ||
        scopes.some((scope) => inScope({ productId, categoryId }, scope)),
    )
    .map(({ id }) => id);
  await tx.$queryRaw`
    SELECT 1 FROM "Product" WHERE "id" = ANY(${productIds}::text[]) ORDER BY "id" FOR UPDATE`;
  await rebuildLockedTimelines(tx, productIds, new Date());
}

export function createPromotion(
  data: PromotionFormData,
  actor: AuditActor,
): Promise<{ changed: true; id: string }> {
  return db.$transaction(async (tx) => {
    await lockPromotionsForChange(tx);
    await checkConfig(tx, data);
    const created = await tx.autoPromotion.create({
      data: { ...columnsOf(data, noDates), kind: data.kind },
    });
    await rebuildPrices(tx, created);
    await recordAudit(tx, actor, {
      action: "promotion.create",
      entityType: "AutoPromotion",
      entityId: created.id,
      after: auditView(created),
    });
    return { changed: true, id: created.id };
  }, transactionOptions);
}

export function updatePromotion(
  id: string,
  version: string,
  data: PromotionFormData,
  actor: AuditActor,
): Promise<{ changed: true; version: string }> {
  return db.$transaction(async (tx) => {
    await lockPromotionsForChange(tx);
    const promotion = await findPromotion(tx, id);
    if (promotion.kind !== data.kind) refusePromotion("not_found");
    checkVersion(promotion, version, "promotion_changed");
    await checkConfig(tx, data);
    const updated = await tx.autoPromotion.update({
      where: { id },
      data: { ...columnsOf(data, promotion), savedAt: nextVersion(promotion) },
    });
    await rebuildPrices(tx, promotion, updated);
    await recordAudit(tx, actor, {
      action: "promotion.update",
      entityType: "AutoPromotion",
      entityId: id,
      before: auditView(promotion),
      after: auditView(updated),
    });
    return { changed: true, version: updated.savedAt.toISOString() };
  }, transactionOptions);
}

// Switching a running sale off ends it now: prices go back at once and the history keeps the days
// it really lasted. Switched on again, it is a new reduction from that moment.
export function setPromotionActive(
  id: string,
  version: string,
  active: boolean,
  actor: AuditActor,
): Promise<{ changed: boolean }> {
  return db.$transaction(async (tx) => {
    await lockPromotionsForChange(tx);
    const promotion = await findPromotion(tx, id);
    if (promotion.active === active) return { changed: false };
    checkVersion(promotion, version, "list_outdated");
    const updated = await tx.autoPromotion.update({
      where: { id },
      data: { active, savedAt: nextVersion(promotion) },
    });
    await rebuildPrices(tx, updated);
    await recordAudit(tx, actor, {
      action: "promotion.switch",
      entityType: "AutoPromotion",
      entityId: id,
      before: { active: promotion.active },
      after: { active },
    });
    return { changed: true };
  }, transactionOptions);
}

// Whether a customer could already see a price or get a discount from it.
async function wasUsed(tx: Tx, promotionId: string): Promise<boolean> {
  const prices = await tx.priceHistory.count({
    where: { promotionId },
  });
  if (prices > 0) return true;
  const orders = await tx.order.count({
    where: { promotionDiscounts: { array_contains: [{ id: promotionId }] } },
  });
  return orders > 0;
}

export function deletePromotion(
  id: string,
  version: string,
  actor: AuditActor,
): Promise<{ changed: true }> {
  return db.$transaction(async (tx) => {
    await lockPromotionsForChange(tx);
    const promotion = await findPromotion(tx, id);
    checkVersion(promotion, version, "list_outdated");
    await tx.autoPromotion.delete({ where: { id } });
    await rebuildPrices(tx, promotion);
    // Only now: the sale may have started while this was waiting. What was only planned is gone
    // from the history, so whatever is left was seen, and the refusal takes the deletion back.
    if (await wasUsed(tx, id)) refusePromotion("promotion_used");
    await recordAudit(tx, actor, {
      action: "promotion.delete",
      entityType: "AutoPromotion",
      entityId: id,
      before: auditView(promotion),
    });
    return { changed: true };
  }, transactionOptions);
}

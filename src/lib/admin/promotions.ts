import type { AutoPromotion } from "@/generated/prisma/client";
import { DiscountType, PromotionKind } from "@/generated/prisma/enums";
import { priceText, numberText } from "@/lib/admin/form-text";
import { categoryOrder } from "@/lib/catalog/queries";
import { db } from "@/lib/db";
import { toDayRange } from "@/lib/pricing/day-range";
import {
  bundleConfigSchema,
  discountScopeSchema,
  minBundleParts,
  scheduledSaleConfigSchema,
  type DiscountScope,
} from "@/lib/pricing/promotion-config";
import { promotionStateOf } from "@/lib/pricing/promotion-state";
import type {
  AdminDiscountCodeFormData,
  AdminDiscountCodeRow,
  AdminPromotionFormData,
  AdminPromotionRow,
  ScopeChoices,
  ScopeSummary,
} from "@/lib/types/admin-promotions";
import { partValue, type ScopeInput } from "@/lib/validation/promotion-forms";

// What the panel shows about discount codes and automatic promotions.

const summaryOf = (scope: DiscountScope | null): ScopeSummary =>
  scope && {
    categories: scope.categoryIds?.length ?? 0,
    products: scope.productIds?.length ?? 0,
  };

// A scope that cannot be read covers nothing at the checkout, so it must not look like, or be saved
// as, the whole shop.
const readScope = (scope: unknown): DiscountScope | null => {
  const parsed = discountScopeSchema.nullable().safeParse(scope);
  return parsed.success ? parsed.data : {};
};

const newestFirst = [{ createdAt: "desc" }, { id: "asc" }] as const;

export async function listDiscountCodes(now = new Date()): Promise<AdminDiscountCodeRow[]> {
  const codes = await db.discountCode.findMany({
    orderBy: [...newestFirst],
    include: { _count: { select: { redemptions: true } } },
  });
  return codes.map((code) => ({
    id: code.id,
    version: code.savedAt.toISOString(),
    code: code.code,
    type: code.type,
    value: code.value,
    minCartGross: code.minCartGross,
    firstOrderOnly: code.firstOrderOnly,
    maxUsesPerCustomer: code.maxUsesPerCustomer,
    scope: summaryOf(readScope(code.scope)),
    usedCount: code.usedCount,
    maxUses: code.maxUses,
    everUsed: code._count.redemptions > 0,
    days: toDayRange(code),
    active: code.active,
    state: promotionStateOf(code, now),
  }));
}

// The names of the products and categories the bundles are made of.
async function namesOfParts(promotions: readonly AutoPromotion[]): Promise<Map<string, string>> {
  const parts = promotions.flatMap(
    ({ config }) => bundleConfigSchema.safeParse(config).data?.parts ?? [],
  );
  const idsOf = (kind: "product" | "category") =>
    parts.filter((part) => part.kind === kind).map(({ id }) => id);
  const [products, categories] = await Promise.all([
    db.product.findMany({
      where: { id: { in: idsOf("product") } },
      select: { id: true, name: true },
    }),
    db.category.findMany({
      where: { id: { in: idsOf("category") } },
      select: { id: true, name: true },
    }),
  ]);
  return new Map([
    ...products.map(({ id, name }) => [partValue({ kind: "product", id }), name] as const),
    ...categories.map(({ id, name }) => [partValue({ kind: "category", id }), name] as const),
  ]);
}

export async function listPromotions(now = new Date()): Promise<AdminPromotionRow[]> {
  const promotions = await db.autoPromotion.findMany({ orderBy: [...newestFirst] });
  const names = await namesOfParts(promotions.filter(({ kind }) => kind === PromotionKind.BUNDLE));
  return promotions.map((promotion) => {
    const sale = scheduledSaleConfigSchema.safeParse(promotion.config).data;
    const bundle = bundleConfigSchema.safeParse(promotion.config).data;
    return {
      id: promotion.id,
      version: promotion.savedAt.toISOString(),
      name: promotion.name,
      kind: promotion.kind,
      percent: (sale ?? bundle)?.percent ?? null,
      scope: summaryOf(sale?.scope ?? null),
      parts: bundle?.parts.map((part) => names.get(partValue(part)) ?? "") ?? [],
      days: toDayRange(promotion),
      active: promotion.active,
      state: promotionStateOf(promotion, now),
    };
  });
}

// Products of the past are offered only where they are already chosen.
export async function listScopeChoices(chosen: readonly string[] = []): Promise<ScopeChoices> {
  const [categories, products] = await Promise.all([
    db.category.findMany({ orderBy: categoryOrder, select: { id: true, name: true } }),
    db.product.findMany({
      where: { OR: [{ deletedAt: null }, { id: { in: [...chosen] } }] },
      orderBy: [{ name: "asc" }, { id: "asc" }],
      select: { id: true, name: true, deletedAt: true },
    }),
  ]);
  return {
    categories,
    products: products.map(({ id, name, deletedAt }) => ({
      id,
      name,
      deleted: deletedAt !== null,
    })),
  };
}

// What no longer exists is left out, so the form shows only what can be saved again.
function toScopeInput(scope: DiscountScope | null, choices: ScopeChoices): ScopeInput {
  const kept = (ids: readonly string[] = [], known: readonly { id: string }[]) =>
    ids.filter((id) => known.some((choice) => choice.id === id));
  return {
    kind: scope ? "selected" : "all",
    categoryIds: kept(scope?.categoryIds, choices.categories),
    productIds: kept(scope?.productIds, choices.products),
  };
}

export async function getAdminDiscountCode(
  id: string,
): Promise<{ discountCode: AdminDiscountCodeFormData; choices: ScopeChoices } | null> {
  const code = await db.discountCode.findUnique({
    where: { id },
    include: { _count: { select: { redemptions: true } } },
  });
  if (!code) return null;
  const scope = readScope(code.scope);
  const choices = await listScopeChoices(scope?.productIds);
  const valueTexts: Record<DiscountType, string> = {
    PERCENT: String(code.value),
    AMOUNT: priceText(code.value),
    FREE_SHIPPING: "",
  };
  return {
    choices,
    discountCode: {
      id,
      version: code.savedAt.toISOString(),
      everUsed: code._count.redemptions > 0,
      values: {
        code: code.code,
        discount: { type: code.type, value: valueTexts[code.type] },
        minCart: code.minCartGross === null ? "" : priceText(code.minCartGross),
        maxUses: numberText(code.maxUses),
        maxUsesPerCustomer: numberText(code.maxUsesPerCustomer),
        firstOrderOnly: code.firstOrderOnly,
        days: toDayRange(code),
        scope: toScopeInput(scope, choices),
        active: code.active,
      },
    },
  };
}

export async function getAdminPromotion(
  id: string,
): Promise<{ promotion: AdminPromotionFormData; choices: ScopeChoices } | null> {
  const promotion = await db.autoPromotion.findUnique({ where: { id } });
  if (!promotion) return null;
  const common = {
    name: promotion.name,
    days: toDayRange(promotion),
    active: promotion.active,
  };
  const row = { id, version: promotion.savedAt.toISOString() };

  if (promotion.kind === PromotionKind.SCHEDULED_SALE) {
    const config = scheduledSaleConfigSchema.safeParse(promotion.config).data;
    const choices = await listScopeChoices(config?.scope?.productIds);
    // Settings that cannot be read open as an empty choice, never as the whole shop.
    const scope = config ? config.scope : {};
    return {
      choices,
      promotion: {
        ...row,
        values: {
          kind: promotion.kind,
          ...common,
          percent: numberText(config?.percent ?? null),
          scope: toScopeInput(scope, choices),
        },
      },
    };
  }

  const config = bundleConfigSchema.safeParse(promotion.config).data;
  const parts = config?.parts ?? [];
  const choices = await listScopeChoices(
    parts.filter(({ kind }) => kind === "product").map(({ id: productId }) => productId),
  );
  const known = { product: choices.products, category: choices.categories };
  return {
    choices,
    promotion: {
      ...row,
      values: {
        kind: promotion.kind,
        ...common,
        percent: numberText(config?.percent ?? null),
        parts:
          parts.length > 0
            ? parts.map((part) => ({
                value: known[part.kind].some(({ id: choiceId }) => choiceId === part.id)
                  ? partValue(part)
                  : "",
              }))
            : Array.from({ length: minBundleParts }, () => ({ value: "" })),
      },
    },
  };
}

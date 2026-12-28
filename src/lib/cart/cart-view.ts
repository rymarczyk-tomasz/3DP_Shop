import { ProductStatus, PromotionKind } from "@/generated/prisma/enums";
import { db, type DbClient } from "@/lib/db";
import { getDispatchDays } from "@/lib/orders/dispatch-time";
import { bundlePromotions, readBundles } from "@/lib/pricing/bundles";
import { calculateCart } from "@/lib/pricing/cart-totals";
import { getEffectivePrices } from "@/lib/pricing/price-store";
import { freeShippingThresholdKey, freeShippingThresholdSchema } from "@/lib/shipping/settings";
import type {
  CartLineInput,
  CartPromotion,
  CartTotals,
  DiscountCodeRecord,
} from "@/lib/types/cart";

export type CartView = {
  totals: CartTotals;
  // Products that left the shop since they were added. The page tells the customer once more
  // until the next change prunes them.
  removedNames: string[];
};

const emptyTotals = (now: Date, threshold: number | null): CartTotals =>
  calculateCart({ lines: [], discount: null, freeShippingThresholdGross: threshold, now });

export async function fetchFreeShippingThreshold(client: DbClient = db): Promise<number | null> {
  const setting = await client.storeSetting.findUnique({
    where: { key: freeShippingThresholdKey },
  });
  const threshold = freeShippingThresholdSchema.safeParse(setting?.value);
  return threshold.success ? threshold.data : null;
}

async function fetchDiscountCode(
  code: string,
  client: DbClient,
): Promise<DiscountCodeRecord | null> {
  return client.discountCode.findUnique({
    where: { code },
    select: {
      code: true,
      type: true,
      value: true,
      minCartGross: true,
      maxUses: true,
      usedCount: true,
      startsAt: true,
      endsAt: true,
      active: true,
      scope: true,
    },
  });
}

async function fetchCartPromotions(client: DbClient, now: Date): Promise<CartPromotion[]> {
  const rows = await client.autoPromotion.findMany({
    where: {
      kind: PromotionKind.BUNDLE,
      active: true,
      AND: [
        { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
        { OR: [{ endsAt: null }, { endsAt: { gt: now } }] },
      ],
    },
    select: { id: true, name: true, config: true },
  });
  return bundlePromotions(readBundles(rows));
}

// Recalculates the cart from the database: current effective prices, product state and the
// stored discount code. `discountCode` overrides the stored code when a new one is being tried.
// `client` lets createOrder read the cart inside its transaction.
export async function loadCartView(
  cartId: string | null,
  options: { now?: Date; discountCode?: string | null; client?: DbClient } = {},
): Promise<CartView> {
  const now = options.now ?? new Date();
  const client = options.client ?? db;
  const threshold = await fetchFreeShippingThreshold(client);
  if (!cartId) {
    return { totals: emptyTotals(now, threshold), removedNames: [] };
  }

  const cart = await client.cart.findUnique({
    where: { id: cartId },
    select: {
      discountCode: true,
      items: {
        orderBy: { id: "asc" },
        select: {
          quantity: true,
          product: {
            select: {
              id: true,
              categoryId: true,
              slug: true,
              name: true,
              status: true,
              deletedAt: true,
              salesPaused: true,
              maxQuantityPerOrder: true,
              availability: true,
              leadTimeDays: true,
              vatRate: true,
              images: { orderBy: { sortOrder: "asc" }, take: 1, select: { url: true, alt: true } },
            },
          },
        },
      },
    },
  });
  if (!cart) {
    return { totals: emptyTotals(now, threshold), removedNames: [] };
  }

  const prices = await getEffectivePrices(
    cart.items.map((item) => item.product.id),
    now,
    client,
  );

  const lines: CartLineInput[] = [];
  const removedNames: string[] = [];
  for (const { quantity, product } of cart.items) {
    const price = prices.get(product.id);
    if (product.status !== ProductStatus.ACTIVE || product.deletedAt || !price) {
      removedNames.push(product.name);
      continue;
    }
    lines.push({
      productId: product.id,
      categoryId: product.categoryId,
      slug: product.slug,
      name: product.name,
      image: product.images[0] ?? null,
      quantity,
      unitGross: price.gross,
      regularUnitGross: price.regularGross,
      isReduced: price.isReduced,
      vatRate: product.vatRate,
      availability: product.availability,
      dispatchDays: getDispatchDays(product),
      salesPaused: product.salesPaused,
      maxQuantityPerOrder: product.maxQuantityPerOrder,
    });
  }

  const code = options.discountCode === undefined ? cart.discountCode : options.discountCode;
  const totals = calculateCart({
    lines,
    discount: code ? { code, record: await fetchDiscountCode(code, client) } : null,
    freeShippingThresholdGross: threshold,
    now,
    promotions: await fetchCartPromotions(client, now),
  });
  return { totals, removedNames };
}

// Header badge: units of products that are still on sale, without pricing the cart.
export async function countCartItems(cartId: string | null): Promise<number> {
  if (!cartId) {
    return 0;
  }
  const { _sum } = await db.cartItem.aggregate({
    where: { cartId, product: { status: ProductStatus.ACTIVE, deletedAt: null } },
    _sum: { quantity: true },
  });
  return _sum.quantity ?? 0;
}

// Drops lines whose product left the shop. Runs on every cart change.
export async function pruneCart(cartId: string): Promise<void> {
  await db.cartItem.deleteMany({
    where: {
      cartId,
      OR: [
        { product: { status: { not: ProductStatus.ACTIVE } } },
        { product: { deletedAt: { not: null } } },
      ],
    },
  });
}

import { ProductStatus } from "@/generated/prisma/enums";
import { db } from "@/lib/db";

export type ReorderOutcome =
  | { ok: true; added: number; skipped: string[]; clamped: boolean }
  | { ok: false; error: "not_found" };

// "Zamów ponownie": puts the products of one of the customer's orders back in the cart, as far
// as they can be bought today. Prices come from the catalogue at checkout, never from the
// order. Paused, hidden and deleted products are skipped by name; quantities stop at the
// per-order limit.
export async function reorderIntoCart(
  userId: string,
  orderNumber: number,
  cartId: string,
): Promise<ReorderOutcome> {
  // The user id from the session is part of the filter, so another customer's number finds
  // nothing.
  const order = await db.order.findFirst({
    where: { userId, number: orderNumber },
    select: {
      items: { orderBy: { id: "asc" }, select: { productId: true, name: true, quantity: true } },
    },
  });
  if (!order) return { ok: false, error: "not_found" };

  const wanted = new Map<string, { name: string; quantity: number }>();
  const skipped: string[] = [];
  for (const item of order.items) {
    if (!item.productId) {
      skipped.push(item.name);
      continue;
    }
    const entry = wanted.get(item.productId);
    wanted.set(item.productId, {
      name: item.name,
      quantity: (entry?.quantity ?? 0) + item.quantity,
    });
  }

  const products = await db.product.findMany({
    where: {
      id: { in: [...wanted.keys()] },
      status: ProductStatus.ACTIVE,
      deletedAt: null,
      salesPaused: false,
    },
    select: { id: true, maxQuantityPerOrder: true },
  });
  const buyable = new Map(products.map((product) => [product.id, product.maxQuantityPerOrder]));

  let added = 0;
  let clamped = false;
  await db.$transaction(async (tx) => {
    for (const [productId, { name, quantity }] of wanted) {
      const max = buyable.get(productId);
      if (max === undefined) {
        skipped.push(name);
        continue;
      }
      const existing = await tx.cartItem.findUnique({
        where: { cartId_productId: { cartId, productId } },
        select: { quantity: true },
      });
      const current = existing?.quantity ?? 0;
      const next = Math.min(current + quantity, max);
      if (next < current + quantity) clamped = true;
      if (next === current) continue;
      await tx.cartItem.upsert({
        where: { cartId_productId: { cartId, productId } },
        create: { cartId, productId, quantity: next },
        update: { quantity: next },
      });
      added += 1;
    }
  });

  return { ok: true, added, skipped, clamped };
}

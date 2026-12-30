import { randomUUID } from "node:crypto";
import {
  PaymentMethod,
  ProductAvailability,
  ProductStatus,
  ShippingCarrier,
} from "@/generated/prisma/enums";
import { createCartToken, hashCartToken } from "@/lib/cart/cart-cookie";
import { db } from "@/lib/db";
import { createOrder } from "@/lib/orders/create-order";
import { rebuildPriceTimeline } from "@/lib/pricing/price-store";
import { checkoutSchema, type CheckoutInput } from "@/lib/validation/checkout";

const day = 24 * 60 * 60 * 1000;

export const courierShipping = {
  carrier: ShippingCarrier.DPD,
  address: { street: "Kurierska 2", postalCode: "30-001", city: "Kraków" },
};

export const lockerShipping = {
  carrier: ShippingCarrier.INPOST_LOCKER,
  pickupPointId: "MCK01A",
};

// A product of one suite, with the carts and orders made for it. Everything is found again by the
// prefix, which is also the domain of the customers' addresses.
export function createBuyer(prefix: string) {
  const domain = `${prefix}.example.com`;
  let productId = "";

  async function remove() {
    const orders = await db.order.findMany({
      where: { email: { endsWith: `@${domain}` } },
      select: { id: true },
    });
    const orderId = { in: orders.map(({ id }) => id) };
    await db.notification.deleteMany({ where: { orderId } });
    await db.returnRequest.deleteMany({ where: { orderId } });
    await db.consent.deleteMany({ where: { orderId } });
    await db.review.deleteMany({ where: { orderId } });
    await db.refund.deleteMany({ where: { orderId } });
    await db.orderEvent.deleteMany({ where: { orderId } });
    await db.shipment.deleteMany({ where: { orderId } });
    await db.payment.deleteMany({ where: { orderId } });
    await db.orderItem.deleteMany({ where: { orderId } });
    await db.order.deleteMany({ where: { id: orderId } });
    await db.cart.deleteMany({ where: { items: { some: { product: { slug: prefix } } } } });
    await db.user.deleteMany({ where: { email: { endsWith: `@${domain}` } } });
    await db.priceHistory.deleteMany({ where: { product: { slug: prefix } } });
    await db.product.deleteMany({ where: { slug: prefix } });
    await db.category.deleteMany({ where: { slug: prefix } });
  }

  async function create() {
    await remove();
    for (const [carrier, name, priceGross] of [
      [ShippingCarrier.INPOST_LOCKER, "InPost Paczkomat", 1599],
      [ShippingCarrier.INPOST_COURIER, "Kurier InPost", 1899],
      [ShippingCarrier.DPD, "DPD", 1999],
    ] as const) {
      await db.shippingMethod.upsert({
        where: { carrier },
        update: {},
        create: { carrier, name, priceGross },
      });
    }
    const category = await db.category.create({ data: { slug: prefix, name: "Buyer test" } });
    const product = await db.product.create({
      data: {
        slug: prefix,
        sku: prefix.toUpperCase(),
        name: "Uchwyt testowy",
        description: "Buyer test",
        priceGross: 3000,
        status: ProductStatus.ACTIVE,
        availability: ProductAvailability.READY,
        categoryId: category.id,
      },
    });
    await rebuildPriceTimeline(product.id, new Date(Date.now() - 2 * day));
    productId = product.id;
  }

  async function makeCart(quantity = 2) {
    const token = createCartToken();
    const cart = await db.cart.create({
      data: {
        tokenHash: hashCartToken(token),
        expiresAt: new Date(Date.now() + day),
        items: { create: [{ productId, quantity }] },
      },
    });
    return { cartId: cart.id, token };
  }

  const checkoutInput = (overrides: Partial<CheckoutInput> = {}): CheckoutInput => ({
    contact: {
      name: "Jan Testowy",
      email: `klient.${randomUUID()}@${domain}`,
      phone: "600100200",
    },
    shipping: lockerShipping,
    payment: { method: PaymentMethod.BANK_TRANSFER },
    invoice: { wantsInvoice: false },
    consents: { terms: true, privacy: true },
    ...overrides,
  });

  async function order(
    overrides: Partial<CheckoutInput> = {},
    { userId = null, now }: { userId?: string | null; now?: Date } = {},
  ) {
    const { cartId } = await makeCart();
    const result = await createOrder({
      data: checkoutSchema.parse(checkoutInput(overrides)),
      cartId,
      userId,
      now,
    });
    if (!result.ok) throw new Error(`Expected an order, received ${result.error}`);
    return result.order;
  }

  async function customer() {
    const id = randomUUID();
    await db.user.create({
      data: { id, name: "Jan Testowy", email: `konto.${id}@${domain}`, emailVerified: true },
    });
    return id;
  }

  return { domain, create, remove, makeCart, checkoutInput, order, customer };
}

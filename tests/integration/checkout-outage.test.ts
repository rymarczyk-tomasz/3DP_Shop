import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const request = vi.hoisted(() => ({
  cookies: new Map<string, string>(),
  headers: new Headers({ "x-forwarded-for": "203.0.113.71" }),
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => {
      const value = request.cookies.get(name);
      return value === undefined ? undefined : { name, value };
    },
    set: () => undefined,
  }),
  headers: async () => request.headers,
}));

import { OrderStatus, PaymentMethod, ShippingCarrier } from "@/generated/prisma/enums";
import { placeOrder } from "@/lib/checkout/actions";
import { loadCheckoutView } from "@/lib/checkout/checkout-view";
import { db } from "@/lib/db";
import { currentLegalVersions } from "@/lib/legal/store";
import { createMockShippingProvider } from "@/lib/integrations/mock/shipping";
import { findOrderIdByAccessToken } from "@/lib/orders/order-access";
import * as shippingRegistry from "@/lib/shipping/registry";
import type { ShippingProvider } from "@/lib/shipping/types";
import type { CheckoutInput } from "@/lib/validation/checkout";
import { courierShipping, createBuyer } from "./helpers/buyer";

const buyer = createBuyer("checkout-outage-test");
let logged: ReturnType<typeof vi.spyOn>;

beforeAll(buyer.create);
beforeEach(async () => {
  request.cookies.clear();
  logged = vi.spyOn(console, "error").mockImplementation(() => undefined);
  await db.rateLimit.deleteMany({ where: { key: { startsWith: "checkout:" } } });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});
afterAll(buyer.remove);

// The real Furgonetka module with its keys, before the owner connects the account in the panel.
function furgonetkaNotConnected() {
  vi.stubEnv("SHIPPING_PROVIDER", "furgonetka");
  vi.stubEnv("FURGONETKA_CLIENT_ID", "test-client");
  vi.stubEnv("FURGONETKA_CLIENT_SECRET", "test-secret");
}

function brokerWith(changes: Partial<ShippingProvider>) {
  vi.spyOn(shippingRegistry, "getShippingProvider").mockReturnValue({
    ...createMockShippingProvider({ secret: "integration-tests-only-mock-secret" }),
    ...changes,
  });
}

async function submit(overrides: Partial<CheckoutInput>) {
  const { cartId, token } = await buyer.makeCart(1);
  request.cookies.set("__Host-cart", token);
  const { totals, shippingOptions } = await loadCheckoutView(cartId);
  const input = buyer.checkoutInput(overrides);
  const option = shippingOptions.find(({ carrier }) => carrier === input.shipping.carrier);
  const order = () =>
    placeOrder({
      ...input,
      shown: {
        totalGross: totals.totalGross + (option?.priceGross ?? 0),
        pieces: 1,
        legal,
      },
    });
  const legal = await currentLegalVersions();
  return { cartId, email: input.contact.email, order };
}

const itemsIn = (cartId: string) => db.cartItem.count({ where: { cartId } });

describe("checkout without the shipping broker", () => {
  it("renders while Furgonetka is not connected: couriers on sale, lockers unavailable", async () => {
    furgonetkaNotConnected();
    const { cartId } = await buyer.makeCart(1);
    const view = await loadCheckoutView(cartId);
    const available = Object.fromEntries(
      view.shippingOptions.map((option) => [option.carrier, option.available]),
    );
    expect(available).toEqual({ INPOST_LOCKER: false, INPOST_COURIER: true, DPD: true });
    expect(view.pickupPointMap).toBeNull();
    expect(logged).toHaveBeenCalled();
  });

  it("renders when the broker is not configured at all", async () => {
    vi.stubEnv("SHIPPING_PROVIDER", "furgonetka");
    const { cartId } = await buyer.makeCart(1);
    const { shippingOptions } = await loadCheckoutView(cartId);
    expect(shippingOptions.filter(({ available }) => available)).toHaveLength(2);
  });

  it("does not wait for a broker that never answers", async () => {
    brokerWith({ listMethods: () => new Promise(() => undefined) });
    const { cartId } = await buyer.makeCart(1);
    const startedAt = Date.now();
    const { shippingOptions } = await loadCheckoutView(cartId);
    expect(Date.now() - startedAt).toBeLessThan(10_000);
    expect(shippingOptions.find(({ carrier }) => carrier === "INPOST_LOCKER")?.available).toBe(
      false,
    );
  });

  it("orders with a courier, priced from the shop's own settings", async () => {
    furgonetkaNotConnected();
    const { cartId, email, order } = await submit({ shipping: courierShipping });
    const result = await order();
    expect(result).toMatchObject({ ok: true, payment: { kind: "bank_transfer" } });
    const saved = await db.order.findFirstOrThrow({ where: { email } });
    const method = await db.shippingMethod.findUniqueOrThrow({
      where: { carrier: ShippingCarrier.DPD },
    });
    expect(saved.shippingGross).toBe(method.priceGross);
    expect(await itemsIn(cartId)).toBe(0);
    // The button again: no second order.
    await expect(order()).resolves.toMatchObject({ ok: false, error: "empty_cart" });
    await expect(db.order.count({ where: { email } })).resolves.toBe(1);
  });

  it("refuses a locker nobody can confirm and keeps the cart", async () => {
    furgonetkaNotConnected();
    const { cartId, email, order } = await submit({});
    await expect(order()).resolves.toEqual({ ok: false, error: "pickup_points_unavailable" });
    expect(await itemsIn(cartId)).toBe(1);
    await expect(db.order.count({ where: { email } })).resolves.toBe(0);
  });

  it("refuses a locker when the broker stops answering between the page and the order", async () => {
    brokerWith({
      getPickupPoint: async () => {
        throw new Error("Furgonetka API HTTP 503");
      },
    });
    const { cartId, order } = await submit({});
    await expect(order()).resolves.toEqual({ ok: false, error: "pickup_points_unavailable" });
    expect(await itemsIn(cartId)).toBe(1);
  });
});

describe("checkout without the payment operator", () => {
  it("offers the bank transfer alone while the operator is not configured", async () => {
    vi.stubEnv("PAYMENT_PROVIDER", "p24");
    const { cartId } = await buyer.makeCart(1);
    const { paymentMethods } = await loadCheckoutView(cartId);
    expect(paymentMethods).toEqual([PaymentMethod.BANK_TRANSFER]);
  });

  it("leads to the order when the operator does not answer, and orders once", async () => {
    vi.stubEnv("PAYMENT_PROVIDER", "p24");
    for (const name of ["P24_MERCHANT_ID", "P24_POS_ID", "P24_CRC", "P24_API_KEY"]) {
      vi.stubEnv(name, "100000");
    }
    vi.stubGlobal("fetch", async () => {
      throw new DOMException("The operation was aborted due to timeout", "TimeoutError");
    });
    try {
      const { email, order } = await submit({ payment: { method: PaymentMethod.ONLINE } });
      const result = await order();
      expect(result).toMatchObject({
        ok: true,
        payment: { kind: "failed", reason: "provider_error" },
      });
      if (!result.ok) return;
      await expect(findOrderIdByAccessToken(result.accessToken)).resolves.not.toBeNull();
      await expect(order()).resolves.toMatchObject({ ok: false, error: "empty_cart" });
      const orders = await db.order.findMany({ where: { email }, select: { status: true } });
      expect(orders).toEqual([{ status: OrderStatus.NEW }]);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

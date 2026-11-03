import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as cronPost } from "@/app/api/cron/[job]/route";
import { POST as shippingWebhookPost } from "@/app/api/webhooks/shipping/[provider]/route";
import {
  NotificationKind,
  NotificationStatus,
  OrderStatus,
  ParcelSize,
  PaymentMethod,
  ProductStatus,
  ShipmentStatus,
  ShippingCarrier,
} from "@/generated/prisma/enums";
import { syncShipments } from "@/lib/cron/sync-shipments";
import { db } from "@/lib/db";
import { createMockShippingProvider } from "@/lib/integrations/mock/shipping";
import { signMockJson } from "@/lib/integrations/mock/signature";
import { recordManualShipment, ShipOrderError, shipOrder } from "@/lib/shipping/ship-order";
import type { ShippingProvider } from "@/lib/shipping/types";

const prefix = "shipping-test";
const emailDomain = "shipping-test.example.com";
const mockSecret = "integration-tests-only-mock-secret";
const cronSecret = "integration-tests-only-cron-secret";

const productIds: Record<"weighed" | "unweighed", string> = { weighed: "", unweighed: "" };

async function removeFixtures() {
  const orders = await db.order.findMany({
    where: { email: { endsWith: emailDomain } },
    select: { id: true },
  });
  const orderIds = orders.map((order) => order.id);
  await db.notification.deleteMany({ where: { orderId: { in: orderIds } } });
  await db.orderEvent.deleteMany({ where: { orderId: { in: orderIds } } });
  await db.shipment.deleteMany({ where: { orderId: { in: orderIds } } });
  await db.orderItem.deleteMany({ where: { orderId: { in: orderIds } } });
  await db.order.deleteMany({ where: { id: { in: orderIds } } });
  await db.webhookEvent.deleteMany({
    where: { provider: "mock", externalId: { startsWith: prefix } },
  });
  await db.product.deleteMany({ where: { slug: { startsWith: prefix } } });
  await db.category.deleteMany({ where: { slug: prefix } });
}

async function createOrder({
  status = OrderStatus.PAID,
  carrier = ShippingCarrier.INPOST_LOCKER,
}: { status?: OrderStatus; carrier?: ShippingCarrier } = {}) {
  const locker = carrier === ShippingCarrier.INPOST_LOCKER;
  return db.order.create({
    data: {
      status,
      accessTokenHash: randomBytes(16).toString("hex"),
      accessTokenExpiresAt: new Date(Date.now() + 86_400_000),
      email: `klient.${randomBytes(4).toString("hex")}@${emailDomain}`,
      emailHmac: randomBytes(16).toString("hex"),
      phone: "500600701",
      customerName: "Anna Testowa",
      shippingCarrier: carrier,
      shippingName: locker ? "InPost Paczkomat" : "Kurier",
      ...(locker
        ? { pickupPointId: "MCK01A" }
        : {
            shippingAddress: {
              street: "Testowa 1",
              postalCode: "00-001",
              city: "Warszawa",
              country: "PL",
            },
          }),
      shippingGross: 1599,
      shippingVatRate: 23,
      itemsGross: 10000,
      totalGross: 11599,
      estimatedDispatchDays: 2,
      paymentMethod: PaymentMethod.BANK_TRANSFER,
      items: {
        create: [
          {
            productId: productIds.weighed,
            name: "Weighed",
            sku: "SHIPPING-TEST-WEIGHED",
            unitGross: 5000,
            regularUnitGross: 5000,
            vatRate: 23,
            quantity: 1,
            lineTotalGross: 5000,
            dispatchDays: 2,
          },
          {
            productId: productIds.unweighed,
            name: "Unweighed",
            sku: "SHIPPING-TEST-UNWEIGHED",
            unitGross: 5000,
            regularUnitGross: 5000,
            vatRate: 23,
            quantity: 1,
            lineTotalGross: 5000,
            dispatchDays: 2,
          },
        ],
      },
    },
  });
}

const mockProvider = () => createMockShippingProvider({ secret: mockSecret });

beforeAll(async () => {
  await removeFixtures();
  const category = await db.category.create({ data: { slug: prefix, name: "Shipping test" } });
  for (const [key, weightGrams, parcelSize] of [
    ["weighed", 300, ParcelSize.B],
    ["unweighed", null, ParcelSize.A],
  ] as const) {
    const product = await db.product.create({
      data: {
        slug: `${prefix}-${key}`,
        sku: `SHIPPING-TEST-${key.toUpperCase()}`,
        name: `Shipping test ${key}`,
        description: "Shipping test",
        priceGross: 5000,
        status: ProductStatus.ACTIVE,
        categoryId: category.id,
        weightGrams,
        parcelSize,
      },
    });
    productIds[key] = product.id;
  }
});

beforeEach(() => {
  vi.restoreAllMocks();
});

afterAll(async () => {
  await removeFixtures();
});

describe("shipOrder", () => {
  it("creates the shipment, marks the order SHIPPED and sends the e-mail", async () => {
    const order = await createOrder();
    const provider = mockProvider();
    const createShipment = vi.spyOn(provider, "createShipment");
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    const result = await shipOrder(order.id, { provider, actorLabel: "test" });
    expect(result.kind).toBe("shipped");
    expect(result.warnings).toEqual([{ sku: "SHIPPING-TEST-UNWEIGHED", reason: "missing_weight" }]);
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining("SKU SHIPPING-TEST-UNWEIGHED missing_weight"),
    );
    expect(createShipment).toHaveBeenCalledWith(
      expect.objectContaining({
        parcel: { size: ParcelSize.B, weightGrams: 800 },
        pickupPointId: "MCK01A",
        reference: String(order.number),
      }),
    );

    const saved = await db.order.findUniqueOrThrow({
      where: { id: order.id },
      include: { shipment: true, events: true, notifications: true },
    });
    expect(saved.status).toBe(OrderStatus.SHIPPED);
    expect(saved.shipment).toMatchObject({ provider: "mock", status: ShipmentStatus.CREATED });
    expect(saved.shipment?.trackingNumber).toMatch(/^MOCK/);
    expect(saved.events.map((event) => event.type)).toContain("STATUS_SHIPPED");
    expect(saved.notifications).toEqual([
      expect.objectContaining({
        kind: NotificationKind.ORDER_SHIPPED,
        status: NotificationStatus.SENT,
      }),
    ]);
  });

  it("does nothing the second time", async () => {
    const order = await createOrder();
    const provider = mockProvider();
    vi.spyOn(console, "warn").mockImplementation(() => {});
    await shipOrder(order.id, { provider });
    const createShipment = vi.spyOn(provider, "createShipment");
    await expect(shipOrder(order.id, { provider })).resolves.toMatchObject({
      kind: "already_shipped",
    });
    expect(createShipment).not.toHaveBeenCalled();
  });

  it("ships an order shipped twice at once only once", async () => {
    const order = await createOrder({ carrier: ShippingCarrier.DPD });
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const results = await Promise.all([
      shipOrder(order.id, { provider: mockProvider() }),
      shipOrder(order.id, { provider: mockProvider() }),
    ]);
    expect(results.map((result) => result.kind).sort()).toEqual(["already_shipped", "shipped"]);
    expect(
      await db.orderEvent.count({ where: { orderId: order.id, type: "STATUS_SHIPPED" } }),
    ).toBe(1);
  });

  it("refuses an unpaid order without asking the broker", async () => {
    const order = await createOrder({ status: OrderStatus.AWAITING_PAYMENT });
    const provider = mockProvider();
    const createShipment = vi.spyOn(provider, "createShipment");
    await expect(shipOrder(order.id, { provider })).rejects.toBeInstanceOf(ShipOrderError);
    expect(createShipment).not.toHaveBeenCalled();
  });
});

describe("recordManualShipment", () => {
  it("records a number entered by hand and sends the e-mail", async () => {
    const order = await createOrder({ carrier: ShippingCarrier.DPD });
    await recordManualShipment(order.id, {
      trackingNumber: "0000123456789",
      trackingUrl: "https://tracktrace.dpd.com.pl/parcelDetails?typ=1&p1=0000123456789",
    });
    const saved = await db.order.findUniqueOrThrow({
      where: { id: order.id },
      include: { shipment: true },
    });
    expect(saved.status).toBe(OrderStatus.SHIPPED);
    expect(saved.shipment).toMatchObject({
      provider: "manual",
      externalId: null,
      trackingNumber: "0000123456789",
    });
  });

  it("rejects a tracking link that is not https", async () => {
    const order = await createOrder({ carrier: ShippingCarrier.DPD });
    await expect(
      recordManualShipment(order.id, {
        trackingNumber: "0000123456789",
        trackingUrl: "javascript:alert(1)",
      }),
    ).rejects.toThrow();
  });
});

describe("tracking updates", () => {
  async function shippedOrder() {
    const order = await createOrder();
    vi.spyOn(console, "warn").mockImplementation(() => {});
    await shipOrder(order.id, { provider: mockProvider() });
    return db.shipment.findUniqueOrThrow({ where: { orderId: order.id } });
  }

  const webhook = (externalId: string, status: ShipmentStatus) => {
    const { body, headers } = signMockJson(
      { eventId: `${prefix}:${externalId}:${status}`, externalId, status },
      mockSecret,
    );
    return shippingWebhookPost(
      new Request("http://localhost:3000/api/webhooks/shipping/mock", {
        method: "POST",
        headers,
        body,
      }),
      { params: Promise.resolve({ provider: "mock" }) },
    );
  };

  it("completes the order on a delivered webhook, once", async () => {
    const shipment = await shippedOrder();
    expect((await webhook(shipment.externalId!, ShipmentStatus.DELIVERED)).status).toBe(200);
    expect((await webhook(shipment.externalId!, ShipmentStatus.DELIVERED)).status).toBe(200);
    const order = await db.order.findUniqueOrThrow({ where: { id: shipment.orderId } });
    expect(order.status).toBe(OrderStatus.DELIVERED);
    expect(
      await db.orderEvent.count({ where: { orderId: order.id, type: "STATUS_DELIVERED" } }),
    ).toBe(1);
  });

  it("acknowledges a status for a parcel the shop did not send", async () => {
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    const response = await webhook("mock_shipment_not_ours", ShipmentStatus.IN_TRANSIT);
    expect(response.status).toBe(200);
    expect(info).toHaveBeenCalled();
  });

  it("sync-shipments asks the broker about open parcels and skips manual ones", async () => {
    const shipment = await shippedOrder();
    const getTracking = vi.fn<ShippingProvider["getTracking"]>(async () => ({
      status: ShipmentStatus.DELIVERED,
      trackingNumber: shipment.trackingNumber,
      trackingUrl: null,
    }));
    const provider = { ...mockProvider(), getTracking };
    const result = await syncShipments(new Date(), {
      providerFor: (id) => (id === "mock" ? provider : null),
    });
    expect(result.updated).toBeGreaterThanOrEqual(1);
    expect(getTracking).toHaveBeenCalledWith({ externalId: shipment.externalId });
    const order = await db.order.findUniqueOrThrow({ where: { id: shipment.orderId } });
    expect(order.status).toBe(OrderStatus.DELIVERED);
    expect(getTracking.mock.calls.some(([input]) => input.externalId === null)).toBe(false);
  });

  it("runs sync-shipments as a cron job", async () => {
    const response = await cronPost(
      new Request("http://localhost:3000/api/cron/sync-shipments", {
        method: "POST",
        headers: { authorization: `Bearer ${cronSecret}` },
      }),
      { params: Promise.resolve({ job: "sync-shipments" }) },
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ job: "sync-shipments" });
  });
});

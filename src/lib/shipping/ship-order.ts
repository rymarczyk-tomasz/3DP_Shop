import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { OrderStatus, ShipmentStatus } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { notifySafely, orderNotifications } from "@/lib/notifications/orders";
import { transitionOrder } from "@/lib/orders/status";
import { computeParcel, defaultItemWeightGrams, type ParcelWarning } from "@/lib/shipping/parcel";
import { getShippingProvider } from "@/lib/shipping/registry";
import type { ShippingProvider } from "@/lib/shipping/types";

// Sending an order (docs/ARCHITECTURE.md, section 4). Stage 10 calls these from the admin panel
// after checking the ADMIN role; until then `npm run ship` runs them in development.

export class ShipOrderError extends Error {
  constructor(
    readonly reason: "not_found" | "not_shippable" | "missing_address" | "missing_pickup_point",
    detail: string,
  ) {
    super(`Cannot ship order: ${reason} (${detail})`);
    this.name = "ShipOrderError";
  }
}

export type ShipOrderResult = {
  kind: "shipped" | "already_shipped";
  shipment: { provider: string; trackingNumber: string | null; trackingUrl: string | null };
  warnings: ParcelWarning[];
};

const shippableStatuses: readonly OrderStatus[] = [OrderStatus.PAID, OrderStatus.IN_PROGRESS];

const addressSchema = z.object({
  street: z.string().min(1),
  postalCode: z.string().min(1),
  city: z.string().min(1),
});

async function loadOrder(orderId: string) {
  const order = await db.order.findUnique({
    where: { id: orderId },
    select: {
      id: true,
      number: true,
      status: true,
      shippingCarrier: true,
      customerName: true,
      email: true,
      phone: true,
      shippingAddress: true,
      pickupPointId: true,
      shipment: { select: { provider: true, trackingNumber: true, trackingUrl: true } },
      items: { select: { productId: true, sku: true, quantity: true } },
    },
  });
  if (!order) {
    throw new ShipOrderError("not_found", orderId);
  }
  return order;
}

type ShipmentData = {
  provider: string;
  externalId: string | null;
  trackingNumber: string | null;
  trackingUrl: string | null;
};

// Saves the shipment and moves the order to SHIPPED. The unique orderId on Shipment makes a
// second, parallel save fail, so the order is shipped and announced once.
async function recordShipment(
  order: {
    id: string;
    status: OrderStatus;
    shippingCarrier: Prisma.ShipmentCreateInput["carrier"];
  },
  data: ShipmentData,
  actorLabel: string,
): Promise<boolean> {
  try {
    await db.$transaction(async (tx) => {
      await tx.shipment.create({
        data: {
          orderId: order.id,
          carrier: order.shippingCarrier,
          status: ShipmentStatus.CREATED,
          ...data,
        },
      });
      const moved = await transitionOrder(tx, {
        orderId: order.id,
        from: order.status,
        to: OrderStatus.SHIPPED,
        actor: "admin",
        actorLabel,
        message: `${order.status} → ${OrderStatus.SHIPPED} (${data.provider}${
          data.trackingNumber ? ` ${data.trackingNumber}` : ""
        })`,
      });
      if (!moved) {
        throw new ShipOrderError("not_shippable", "status changed meanwhile");
      }
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return false;
    }
    throw error;
  }
  await notifySafely(() => orderNotifications.orderShipped(order.id));
  return true;
}

export async function shipOrder(
  orderId: string,
  {
    provider = getShippingProvider(),
    actorLabel = "admin",
  }: { provider?: ShippingProvider; actorLabel?: string } = {},
): Promise<ShipOrderResult> {
  const order = await loadOrder(orderId);
  if (order.shipment) {
    return { kind: "already_shipped", shipment: order.shipment, warnings: [] };
  }
  if (!shippableStatuses.includes(order.status)) {
    throw new ShipOrderError("not_shippable", order.status);
  }

  const products = await db.product.findMany({
    where: { id: { in: order.items.flatMap((item) => (item.productId ? [item.productId] : [])) } },
    select: { id: true, parcelSize: true, weightGrams: true },
  });
  const { parcel, warnings } = computeParcel(
    order.items.map((item) => ({
      sku: item.sku,
      quantity: item.quantity,
      product: products.find((product) => product.id === item.productId) ?? null,
    })),
  );
  for (const warning of warnings) {
    console.warn(
      `[shipping] order ${order.number}: SKU ${warning.sku} ${warning.reason}, counted as ${defaultItemWeightGrams} g`,
    );
  }

  const needsPoint = (await provider.listMethods()).find(
    (method) => method.carrier === order.shippingCarrier,
  )?.needsPickupPoint;
  const address = addressSchema.safeParse(order.shippingAddress);
  if (needsPoint && !order.pickupPointId) {
    throw new ShipOrderError("missing_pickup_point", String(order.number));
  }
  if (!needsPoint && !address.success) {
    throw new ShipOrderError("missing_address", String(order.number));
  }

  const created = await provider.createShipment({
    orderId: order.id,
    orderNumber: order.number,
    carrier: order.shippingCarrier,
    parcel,
    receiver: {
      name: order.customerName,
      email: order.email,
      phone: order.phone,
      ...(address.success ? { address: { ...address.data, country: "PL" as const } } : {}),
    },
    ...(needsPoint && order.pickupPointId ? { pickupPointId: order.pickupPointId } : {}),
    reference: String(order.number),
  });

  const shipment = {
    provider: provider.id,
    externalId: created.externalId,
    trackingNumber: created.trackingNumber,
    trackingUrl: created.trackingUrl,
  };
  const recorded = await recordShipment(order, shipment, actorLabel);
  return { kind: recorded ? "shipped" : "already_shipped", shipment, warnings };
}

const manualShipmentSchema = z.object({
  trackingNumber: z.string().trim().min(4).max(64),
  trackingUrl: z
    .url({ protocol: /^https$/ })
    .max(500)
    .optional(),
});

// For methods the broker does not handle: the owner sends the parcel elsewhere and enters the
// number. The input comes from the admin panel, so it is validated here.
export async function recordManualShipment(
  orderId: string,
  input: { trackingNumber: string; trackingUrl?: string },
  { actorLabel = "admin" }: { actorLabel?: string } = {},
): Promise<ShipOrderResult> {
  const data = manualShipmentSchema.parse(input);
  const order = await loadOrder(orderId);
  if (order.shipment) {
    return { kind: "already_shipped", shipment: order.shipment, warnings: [] };
  }
  if (!shippableStatuses.includes(order.status)) {
    throw new ShipOrderError("not_shippable", order.status);
  }
  const shipment = {
    provider: "manual",
    externalId: null,
    trackingNumber: data.trackingNumber,
    trackingUrl: data.trackingUrl ?? null,
  };
  const recorded = await recordShipment(order, shipment, actorLabel);
  return { kind: recorded ? "shipped" : "already_shipped", shipment, warnings: [] };
}

import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { OrderStatus, ShipmentStatus } from "@/generated/prisma/enums";
import { recordAudit, type AuditActor } from "@/lib/admin/audit";
import { db } from "@/lib/db";
import { notifySafely, orderNotifications } from "@/lib/notifications/orders";
import { transitionOrder } from "@/lib/orders/status";
import { computeParcel, defaultItemWeightGrams, type ParcelWarning } from "@/lib/shipping/parcel";
import { getShippingProvider } from "@/lib/shipping/registry";
import type { ShippingProvider } from "@/lib/shipping/types";

// Sending an order (docs/ARCHITECTURE.md, section 4). The admin panel calls these after
// checking the ADMIN role; `npm run ship` runs them in development.

export class ShipOrderError extends Error {
  constructor(
    readonly reason:
      | "not_found"
      | "not_shippable"
      | "shipping_in_progress"
      | "missing_address"
      | "missing_pickup_point"
      | "provider_error",
    detail: string,
    options?: ErrorOptions,
  ) {
    super(`Cannot ship order: ${reason} (${detail})`, options);
    this.name = "ShipOrderError";
  }
}

export type ShipOrderResult = {
  kind: "shipped" | "already_shipped";
  shipment: { provider: string; trackingNumber: string | null; trackingUrl: string | null };
  warnings: ParcelWarning[];
};

const manualProviderId = "manual";

const shippableStatuses: readonly OrderStatus[] = [OrderStatus.PAID, OrderStatus.IN_PROGRESS];

// The broker needs up to a minute. A claim older than this comes from a process that stopped.
const shippingClaimMs = 5 * 60 * 1000;

// Holds the order for the broker, so a number entered by hand meanwhile is refused instead of
// leaving a paid parcel unrecorded. Two parallel broker calls are safe: the broker answers both
// with the same parcel. The second one runs under the claim of the first and never frees it.
async function claimShipping(orderId: string): Promise<Date | null> {
  const startedAt = new Date();
  const { count } = await db.order.updateMany({
    where: {
      id: orderId,
      status: { in: [...shippableStatuses] },
      OR: [
        { shippingStartedAt: null },
        { shippingStartedAt: { lt: new Date(startedAt.getTime() - shippingClaimMs) } },
      ],
    },
    data: { shippingStartedAt: startedAt },
  });
  return count > 0 ? startedAt : null;
}

// Whether the broker clearly said no. After a timeout or a server error the parcel may be ordered
// and paid for, so the claim stays: asking the broker again is safe, another shipment is not.
function isRefusal(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const { status, fieldErrors } = error as Error & { status?: unknown; fieldErrors?: unknown };
  if (Array.isArray(fieldErrors) && fieldErrors.length > 0) return true;
  return (
    typeof status === "number" && status >= 400 && status < 500 && status !== 408 && status !== 429
  );
}

async function releaseShipping(orderId: string, startedAt: Date): Promise<void> {
  await db.order.updateMany({
    where: { id: orderId, shippingStartedAt: startedAt },
    data: { shippingStartedAt: null },
  });
}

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

type Actor = {
  actorLabel?: string;
  // The admin; the audit row lands in the transaction that moves the order to SHIPPED.
  audit?: AuditActor;
};

// Saves the shipment and moves the order to SHIPPED. The order row is locked and the unique
// orderId on Shipment stands behind it, so the order is shipped and announced once. The status is
// read again under the lock: the broker takes seconds, and PAID may be IN_PROGRESS by now.
async function recordShipment(
  order: { id: string; shippingCarrier: Prisma.ShipmentCreateInput["carrier"] },
  data: ShipmentData,
  { actorLabel = "admin", audit }: Actor,
): Promise<boolean> {
  let recorded: boolean;
  try {
    recorded = await db.$transaction(async (tx) => {
      const [current] = await tx.$queryRaw<
        { status: OrderStatus; shippingStartedAt: Date | null }[]
      >`
        SELECT "status", "shippingStartedAt" FROM "Order" WHERE "id" = ${order.id} FOR UPDATE`;
      const existing = await tx.shipment.findUnique({
        where: { orderId: order.id },
        select: { id: true },
      });
      if (existing) return false;
      if (!current || !shippableStatuses.includes(current.status)) {
        throw new ShipOrderError("not_shippable", "status changed meanwhile");
      }
      if (
        data.provider === manualProviderId &&
        current.shippingStartedAt &&
        current.shippingStartedAt.getTime() > Date.now() - shippingClaimMs
      ) {
        throw new ShipOrderError("shipping_in_progress", "the broker is asked right now");
      }
      await tx.shipment.create({
        data: {
          orderId: order.id,
          carrier: order.shippingCarrier,
          status: ShipmentStatus.CREATED,
          ...data,
        },
      });
      await transitionOrder(tx, {
        orderId: order.id,
        from: current.status,
        to: OrderStatus.SHIPPED,
        actor: "admin",
        actorLabel,
        message: `${current.status} → ${OrderStatus.SHIPPED} (${data.provider}${
          data.trackingNumber ? ` ${data.trackingNumber}` : ""
        })`,
      });
      if (audit) {
        await recordAudit(tx, audit, {
          action: "order.ship",
          entityType: "Order",
          entityId: order.id,
          before: { status: current.status },
          after: { status: OrderStatus.SHIPPED, provider: data.provider },
        });
      }
      return true;
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return false;
    }
    throw error;
  }
  if (recorded) await notifySafely(() => orderNotifications.orderShipped(order.id));
  return recorded;
}

// The class, HTTP status and codes of a broker error, also per field ("receiver.phone:invalid").
// Never the message: it may quote the customer's address.
function describeBrokerError(error: unknown): string {
  if (!(error instanceof Error)) return "unknown";
  const technical = (value: unknown) =>
    typeof value === "number" || (typeof value === "string" && /^[\w.[\]-]{1,80}$/.test(value))
      ? [String(value)]
      : [];
  const { status, code, fieldErrors } = error as Error & Record<string, unknown>;
  const fields = (Array.isArray(fieldErrors) ? fieldErrors : []).map(
    (field: { path?: unknown; code?: unknown }) =>
      [...technical(field.path), ...technical(field.code)].join(":"),
  );
  return [error.name, ...technical(status), ...technical(code), ...fields].join(" ");
}

async function askProvider<T>(orderNumber: number, ask: () => Promise<T>): Promise<T> {
  try {
    return await ask();
  } catch (error) {
    console.error(
      `[shipping] order ${orderNumber}: broker call failed`,
      describeBrokerError(error),
    );
    throw new ShipOrderError("provider_error", String(orderNumber), { cause: error });
  }
}

export async function shipOrder(
  orderId: string,
  { provider: givenProvider, ...actor }: { provider?: ShippingProvider } & Actor = {},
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

  const { provider, needsPoint } = await askProvider(order.number, async () => {
    const configured = givenProvider ?? getShippingProvider();
    const methods = await configured.listMethods();
    const method = methods.find(({ carrier }) => carrier === order.shippingCarrier);
    return { provider: configured, needsPoint: method?.needsPickupPoint };
  });
  const address = addressSchema.safeParse(order.shippingAddress);
  if (needsPoint && !order.pickupPointId) {
    throw new ShipOrderError("missing_pickup_point", String(order.number));
  }
  if (!needsPoint && !address.success) {
    throw new ShipOrderError("missing_address", String(order.number));
  }

  const startedAt = await claimShipping(order.id);
  if (!startedAt) {
    // Another broker call holds the order, or it was sent or changed since it was read above.
    const latest = await loadOrder(orderId);
    if (latest.shipment) {
      return { kind: "already_shipped", shipment: latest.shipment, warnings: [] };
    }
    if (!shippableStatuses.includes(latest.status)) {
      throw new ShipOrderError("not_shippable", latest.status);
    }
  }
  const created = await askProvider(order.number, () =>
    provider.createShipment({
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
    }),
  ).catch(async (error: unknown) => {
    // Refused: the owner may correct the data, or send the parcel elsewhere.
    if (startedAt && error instanceof ShipOrderError && isRefusal(error.cause)) {
      await releaseShipping(order.id, startedAt);
    }
    throw error;
  });

  const shipment = {
    provider: provider.id,
    externalId: created.externalId,
    trackingNumber: created.trackingNumber,
    trackingUrl: created.trackingUrl,
  };
  let result: ShipOrderResult;
  try {
    result = await saveShipment(order, shipment, actor);
  } catch (error) {
    // The parcel is ordered and paid for at the broker. A retry finds the same one.
    console.error(
      `[shipping] order ${order.number}: parcel ${created.externalId} ordered but not saved`,
    );
    throw error;
  }
  return { ...result, warnings };
}

// A parallel save won when nothing was recorded, so the answer shows the shipment that is kept.
async function saveShipment(
  order: Awaited<ReturnType<typeof loadOrder>>,
  shipment: ShipmentData,
  actor: Actor,
): Promise<ShipOrderResult> {
  if (await recordShipment(order, shipment, actor)) {
    return { kind: "shipped", shipment, warnings: [] };
  }
  const kept = await db.shipment.findUniqueOrThrow({
    where: { orderId: order.id },
    select: { provider: true, externalId: true, trackingNumber: true, trackingUrl: true },
  });
  if (shipment.externalId && shipment.externalId !== kept.externalId) {
    console.error(
      `[shipping] order ${order.number}: parcel ${shipment.externalId} at ${shipment.provider} is not the saved one`,
    );
  }
  return { kind: "already_shipped", shipment: kept, warnings: [] };
}

export const manualShipmentSchema = z.object({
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
  actor: Actor = {},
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
    provider: manualProviderId,
    externalId: null,
    trackingNumber: data.trackingNumber,
    trackingUrl: data.trackingUrl ?? null,
  };
  return saveShipment(order, shipment, actor);
}

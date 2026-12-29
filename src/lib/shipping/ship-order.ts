import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { NotificationKind, OrderStatus, ShipmentStatus } from "@/generated/prisma/enums";
import { recordAudit, type AuditActor } from "@/lib/admin/audit";
import { db } from "@/lib/db";
import { unrecordedParcelKey } from "@/lib/notifications/keys";
import { deliver, notifySafely, orderNotifications } from "@/lib/notifications/orders";
import {
  readShippingBlock,
  shippingBlock,
  type ShippingBlock,
  unrefundedItems,
} from "@/lib/orders/refund-state";
import { transitionOrder } from "@/lib/orders/status";
import { notOrderedScope } from "@/lib/shipping/not-ordered";
import { computeParcel, defaultItemWeightGrams, type ParcelWarning } from "@/lib/shipping/parcel";
import { getShippingProvider } from "@/lib/shipping/registry";
import {
  acquireShippingLease,
  blocksManualShipment,
  endedLease,
  endShippingLease,
  keepShippingLease,
  type ShippingLease,
} from "@/lib/shipping/shipping-lease";
import type { CreatedShipment, ShippingProvider } from "@/lib/shipping/types";

// Sending an order (docs/ARCHITECTURE.md, section 4). The admin panel calls these after
// checking the ADMIN role; `npm run ship` runs them in development.

export class ShipOrderError extends Error {
  constructor(
    readonly reason:
      | "not_found"
      | "not_shippable"
      | "shipping_in_progress"
      | "refund_pending"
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

function refuseBlocked(block: ShippingBlock | null): void {
  if (block === "nothing_left") throw new ShipOrderError("not_shippable", "everything is refunded");
  if (block) throw new ShipOrderError(block, "a refund of some pieces has no result yet");
}

const shippableStatuses: readonly OrderStatus[] = [OrderStatus.PAID, OrderStatus.IN_PROGRESS];

// A second click waits this long for the first one and then shows its result.
const busyWaitMs = 5_000;
const busyPollMs = 250;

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
      items: { select: { id: true, productId: true, sku: true, quantity: true } },
      refunds: { select: { items: true, status: true } },
    },
  });
  if (!order) {
    throw new ShipOrderError("not_found", orderId);
  }
  return order;
}

type LoadedOrder = Awaited<ReturnType<typeof loadOrder>>;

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
        {
          status: OrderStatus;
          shippingLeaseUntil: Date | null;
          shippingUncertainAt: Date | null;
        }[]
      >`
        SELECT "status", "shippingLeaseUntil", "shippingUncertainAt" FROM "Order"
        WHERE "id" = ${order.id} FOR UPDATE`;
      const existing = await tx.shipment.findUnique({
        where: { orderId: order.id },
        select: { id: true },
      });
      if (existing) return false;
      if (!current || !shippableStatuses.includes(current.status)) {
        throw new ShipOrderError("not_shippable", "status changed meanwhile");
      }
      const manual = data.provider === manualProviderId;
      const block = await readShippingBlock(tx, order.id);
      // The broker's parcel is bought by now, with every piece that was still to be sent, so a
      // partial refund ordered meanwhile does not turn it away.
      if (manual || block === "nothing_left") refuseBlocked(block);
      if (manual && blocksManualShipment(current)) {
        throw new ShipOrderError("shipping_in_progress", "the broker may have the parcel");
      }
      if (manual && current.shippingUncertainAt) {
        // The owner went on without an answer; the history tells to look for a second parcel.
        await tx.orderEvent.create({
          data: { orderId: order.id, type: "SHIPPING_UNCERTAIN", actor: actorLabel },
        });
      }
      await tx.order.update({
        where: { id: order.id },
        data: { ...endedLease, shippingUncertainAt: null },
      });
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

  // Checked here and again under the lease. A refund that is done stays done, so between the two
  // the parcel can only become too large, never too small.
  refuseBlocked(shippingBlock(order.items, order.refunds));
  // Refunded pieces stay in the shop, so they count neither for the size nor for the weight.
  const items = unrefundedItems(order.items, order.refunds);
  const products = await db.product.findMany({
    where: { id: { in: items.flatMap((item) => (item.productId ? [item.productId] : [])) } },
    select: { id: true, parcelSize: true, weightGrams: true },
  });
  const { parcel, warnings } = computeParcel(
    items.map((item) => ({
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
  if (needsPoint && !order.pickupPointId) {
    throw new ShipOrderError("missing_pickup_point", String(order.number));
  }
  if (!needsPoint && !addressSchema.safeParse(order.shippingAddress).success) {
    throw new ShipOrderError("missing_address", String(order.number));
  }

  const lease = await waitForLease(order.id);
  if ("kind" in lease) return lease;
  const stopRenewing = keepShippingLease(lease);
  try {
    let created: CreatedShipment;
    try {
      // Read under the lease, which stops corrections: the owner may have just put the address right.
      const receiver = await loadOrder(order.id);
      const receiverAddress = addressSchema.safeParse(receiver.shippingAddress);
      created = await askProvider(order.number, () =>
        provider.createShipment({
          orderId: order.id,
          orderNumber: order.number,
          carrier: order.shippingCarrier,
          parcel,
          receiver: {
            name: receiver.customerName,
            email: receiver.email,
            phone: receiver.phone,
            ...(receiverAddress.success
              ? { address: { ...receiverAddress.data, country: "PL" as const } }
              : {}),
          },
          ...(needsPoint && receiver.pickupPointId
            ? { pickupPointId: receiver.pickupPointId }
            : {}),
          reference: String(order.number),
          attemptKey: lease.attemptKey,
        }),
      );
    } catch (error) {
      const cause = error instanceof ShipOrderError ? error.cause : error;
      await endShippingLease(lease, notOrderedScope(cause) ?? "uncertain");
      throw error;
    }
    const result = await saveBrokerShipment(order, { provider: provider.id, ...created }, actor);
    return { ...result, warnings };
  } catch (error) {
    // Nothing to do after a lease that has ended. Otherwise the parcel is ordered but not saved,
    // and a retry finds the same one.
    await endShippingLease(lease, "uncertain");
    throw error;
  } finally {
    stopRenewing();
  }
}

// The lease, or the shipment another request saved while this one waited.
async function waitForLease(orderId: string): Promise<ShippingLease | ShipOrderResult> {
  const giveUpAt = Date.now() + busyWaitMs;
  for (;;) {
    const lease = await acquireShippingLease(orderId, shippableStatuses);
    if (typeof lease === "object") return lease;
    if (lease === "not_shippable") {
      // Sent or changed since it was read above.
      const latest = await loadOrder(orderId);
      if (latest.shipment) {
        return { kind: "already_shipped", shipment: latest.shipment, warnings: [] };
      }
      throw new ShipOrderError("not_shippable", latest.status);
    }
    if (lease === "refund_pending") refuseBlocked(lease);
    if (Date.now() >= giveUpAt) {
      throw new ShipOrderError("shipping_in_progress", "another request asks the broker");
    }
    await new Promise((resolve) => setTimeout(resolve, busyPollMs));
  }
}

// The parcel is ordered and paid for, so it is saved even by a request that lost its lease: the
// one that took over gets the same parcel, or reports its own as the extra one. When the order does not take it, the owner has to know.
async function saveBrokerShipment(
  order: LoadedOrder,
  shipment: ShipmentData & { externalId: string },
  actor: Actor,
): Promise<ShipOrderResult> {
  let result: ShipOrderResult;
  try {
    result = await saveShipment(order, shipment, actor);
  } catch (error) {
    if (error instanceof ShipOrderError) {
      await reportUnrecordedParcel(order, shipment, actor);
    } else {
      console.error(
        `[shipping] order ${order.number}: parcel ${shipment.externalId} ordered but not saved`,
      );
    }
    throw error;
  }
  if (result.kind === "already_shipped") {
    const kept = await db.shipment.findUnique({
      where: { orderId: order.id },
      select: { provider: true, externalId: true },
    });
    if (kept?.provider !== shipment.provider || kept.externalId !== shipment.externalId) {
      await reportUnrecordedParcel(order, shipment, actor);
    }
  }
  return result;
}

// The lease should make this impossible, short of a process that stood still for minutes or an
// order refunded meanwhile. The parcel costs money, so it goes to the history, the audit log and,
// through the retried notifications, to the owner's mailbox.
async function reportUnrecordedParcel(
  order: LoadedOrder,
  { provider, externalId }: { provider: string; externalId: string },
  { actorLabel = "admin", audit }: Actor,
): Promise<void> {
  console.error(
    `[shipping] order ${order.number}: parcel ${externalId} at ${provider} is not on the order`,
  );
  const target = {
    dedupeKey: unrecordedParcelKey(provider, externalId),
    orderId: order.id,
    kind: NotificationKind.ADMIN_UNRECORDED_PARCEL,
    returnRequestId: null,
  };
  await db.$transaction(async (tx) => {
    await tx.orderEvent.create({
      data: {
        orderId: order.id,
        type: "UNRECORDED_PARCEL",
        message: `${provider} ${externalId}`,
        actor: actorLabel,
      },
    });
    if (audit) {
      await recordAudit(tx, audit, {
        action: "order.parcel_unrecorded",
        entityType: "Order",
        entityId: order.id,
        after: { provider, externalId },
      });
    }
    await tx.notification.createMany({ data: [target], skipDuplicates: true });
  });
  await notifySafely(() => deliver(target));
}

// A parallel save won when nothing was recorded, so the answer shows the shipment that is kept.
async function saveShipment(
  order: LoadedOrder,
  shipment: ShipmentData,
  actor: Actor,
): Promise<ShipOrderResult> {
  if (await recordShipment(order, shipment, actor)) {
    return { kind: "shipped", shipment, warnings: [] };
  }
  const kept = await db.shipment.findUniqueOrThrow({
    where: { orderId: order.id },
    select: { provider: true, trackingNumber: true, trackingUrl: true },
  });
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

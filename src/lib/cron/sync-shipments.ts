import { NotificationKind, OrderStatus } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { queueOrderNotification } from "@/lib/notifications/orders";
import { finalShipmentStatuses, stuckShipmentWhere } from "@/lib/shipping/parcel-problem";
import { getShippingProviderById } from "@/lib/shipping/registry";
import { applyShipmentStatus } from "@/lib/shipping/shipment-status";
import type { ShippingProvider } from "@/lib/shipping/types";

// Parcels older than this are left alone: anything still open by then needs a person.
const maxAgeMs = 30 * 24 * 60 * 60 * 1000;

const batchSize = 50;

// Every 2 hours (docs/ARCHITECTURE.md, section 9). A safety net for webhooks: a notification may
// be lost, and locally none arrive at all. Shipments entered by hand have no broker to ask.
export async function syncShipments(
  now: Date,
  {
    providerFor = getShippingProviderById,
  }: { providerFor?: (id: string) => ShippingProvider | null } = {},
): Promise<Record<string, number>> {
  const shipments = await db.shipment.findMany({
    where: {
      status: { notIn: [...finalShipmentStatuses] },
      externalId: { not: null },
      provider: { not: "manual" },
      createdAt: { gte: new Date(now.getTime() - maxAgeMs) },
    },
    select: { id: true, orderId: true, provider: true, externalId: true, status: true },
    orderBy: { createdAt: "asc" },
    take: batchSize,
  });

  let updated = 0;
  let failed = 0;
  for (const shipment of shipments) {
    const provider = providerFor(shipment.provider);
    if (!provider || !shipment.externalId) {
      continue;
    }
    try {
      const tracking = await provider.getTracking({ externalId: shipment.externalId });
      if (tracking.status === shipment.status) {
        continue;
      }
      await db.$transaction((tx) =>
        applyShipmentStatus(tx, {
          shipmentId: shipment.id,
          orderId: shipment.orderId,
          status: tracking.status,
          actorLabel: `cron:sync-shipments:${provider.id}`,
        }),
      );
      updated += 1;
    } catch (error) {
      failed += 1;
      console.warn(
        `[cron] sync-shipments: ${shipment.provider} ${shipment.id} failed: ${
          error instanceof Error ? error.message : "unknown"
        }`,
      );
    }
  }
  return { checked: shipments.length, updated, failed, stuck: await reportStuckParcels(now) };
}

// One e-mail per parcel, sent by the retry-post-payment job. A parcel the broker could not be asked
// about counts too: nobody knows where it is.
async function reportStuckParcels(now: Date): Promise<number> {
  const stuck = await db.shipment.findMany({
    where: {
      ...stuckShipmentWhere(now),
      order: {
        status: OrderStatus.SHIPPED,
        notifications: { none: { kind: NotificationKind.ADMIN_PARCEL_STUCK } },
      },
    },
    select: { orderId: true },
  });
  for (const { orderId } of stuck) {
    await queueOrderNotification(db, orderId, NotificationKind.ADMIN_PARCEL_STUCK);
  }
  return stuck.length;
}

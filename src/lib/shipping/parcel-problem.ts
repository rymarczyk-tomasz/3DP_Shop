import type { Prisma } from "@/generated/prisma/client";
import { OrderStatus, ShipmentStatus } from "@/generated/prisma/enums";

// Parcels the owner has to look at: on the way back, or without news for too long.

export type ParcelProblem = "returned" | "stuck";

// Longer than a weekend with a holiday next to it; a Polish parcel normally needs one or two days,
// and a locker keeps it for two.
export const parcelSilenceDays = 5;

const day = 24 * 60 * 60 * 1000;

export const finalShipmentStatuses: readonly ShipmentStatus[] = [
  ShipmentStatus.DELIVERED,
  ShipmentStatus.RETURNED,
];

const silentSince = (now: Date) => new Date(now.getTime() - parcelSilenceDays * day);

// Nobody tells the shop about a parcel with a number entered by hand, so its silence means nothing.
export const stuckShipmentWhere = (now: Date) =>
  ({
    status: { notIn: [...finalShipmentStatuses] },
    provider: { not: "manual" },
    statusChangedAt: { lte: silentSince(now) },
  }) satisfies Prisma.ShipmentWhereInput;

export const parcelProblemSelect = {
  status: true,
  provider: true,
  statusChangedAt: true,
} satisfies Prisma.ShipmentSelect;

type Parcel = Prisma.ShipmentGetPayload<{ select: typeof parcelProblemSelect }>;

// Only while the order is sent: a refund or a delivery confirmed by hand settles the matter.
export function parcelProblemOf(
  { status, shipment }: { status: OrderStatus; shipment: Parcel | null },
  now: Date,
): ParcelProblem | null {
  if (status !== OrderStatus.SHIPPED || !shipment) return null;
  if (shipment.status === ShipmentStatus.RETURNED) return "returned";
  const isStuck =
    !finalShipmentStatuses.includes(shipment.status) &&
    shipment.provider !== "manual" &&
    shipment.statusChangedAt <= silentSince(now);
  return isStuck ? "stuck" : null;
}

export const returnedParcelWhere = {
  status: OrderStatus.SHIPPED,
  shipment: { is: { status: ShipmentStatus.RETURNED } },
} satisfies Prisma.OrderWhereInput;

export const stuckParcelWhere = (now: Date) =>
  ({
    status: OrderStatus.SHIPPED,
    shipment: { is: stuckShipmentWhere(now) },
  }) satisfies Prisma.OrderWhereInput;

export const parcelProblemWhere = (now: Date) =>
  ({ OR: [returnedParcelWhere, stuckParcelWhere(now)] }) satisfies Prisma.OrderWhereInput;

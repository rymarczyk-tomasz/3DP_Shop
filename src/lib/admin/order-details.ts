import { Role } from "@/generated/prisma/enums";
import { availableOrderActions } from "@/lib/admin/available-order-actions";
import { adminInvoicesSelect, toAdminInvoices } from "@/lib/admin/invoices";
import { findFailedOrderEmails } from "@/lib/admin/order-emails";
import { adminRefundsSelect, toAdminRefunds } from "@/lib/admin/refunds";
import { db } from "@/lib/db";
import { readStoredBuyer } from "@/lib/invoices/buyer";
import { readOrderDiscounts } from "@/lib/orders/order-discounts";
import { shippingBlock } from "@/lib/orders/refund-state";
import { manualPaymentProviderId } from "@/lib/payments/registry";
import { formatAddress } from "@/lib/shipping/address";
import { isMockShipmentSwitchEnabled } from "@/lib/shipping/mock-switch";
import { parcelProblemOf, parcelProblemSelect } from "@/lib/shipping/parcel-problem";
import type { PostalAddress } from "@/lib/shipping/types";
import { orderCorrectionFields } from "@/lib/types/order-correction";
import type { AdminOrderDetails, OrderEventActor } from "@/lib/types/admin-orders";

type StoredPickupPoint = { name?: string; address?: Partial<PostalAddress> };

const adminPrefix = "admin:";

// OrderEvent.actor: "admin:<user id>", "customer:<user id>", "webhook:p24", "cron:<job>", "guest".
export function describeActor(
  actor: string | null,
  adminNames: ReadonlyMap<string, string>,
): OrderEventActor {
  const kind = actor?.split(":")[0];
  switch (kind) {
    case "admin": {
      const name = adminNames.get((actor ?? "").slice(adminPrefix.length));
      return { kind, ...(name ? { name } : {}) };
    }
    case "customer":
    case "guest":
    case "webhook":
    case "cron":
      return { kind };
    default:
      return { kind: "system" };
  }
}

const correctedFieldsOf = (message: string | null) => {
  const names = message?.split(",") ?? [];
  return orderCorrectionFields.filter((field) => names.includes(field));
};

// Everything the panel shows about one order. The caller has already checked the admin.
export async function getAdminOrder(number: number): Promise<AdminOrderDetails | null> {
  const order = await db.order.findUnique({
    where: { number },
    select: {
      ...adminRefundsSelect,
      ...adminInvoicesSelect,
      id: true,
      number: true,
      paidAt: true,
      paymentDeadlineAt: true,
      userId: true,
      user: { select: { role: true } },
      customerName: true,
      email: true,
      phone: true,
      shippingName: true,
      shippingAddress: true,
      pickupPoint: true,
      estimatedDispatchDays: true,
      paymentMethod: true,
      itemsGross: true,
      discountGross: true,
      discountCode: true,
      promotionDiscounts: true,
      internalNote: true,
      shipment: {
        select: {
          ...parcelProblemSelect,
          trackingNumber: true,
          trackingUrl: true,
          externalId: true,
        },
      },
      payments: {
        orderBy: adminRefundsSelect.payments.orderBy,
        select: { ...adminRefundsSelect.payments.select, createdAt: true },
      },
      items: {
        orderBy: adminRefundsSelect.items.orderBy,
        select: { ...adminRefundsSelect.items.select, sku: true },
      },
      returns: {
        orderBy: { number: "desc" },
        select: { number: true, type: true, status: true },
      },
      events: {
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        select: { id: true, type: true, actor: true, message: true, createdAt: true },
      },
    },
  });
  if (!order) return null;

  const adminIds = new Set(
    order.events.flatMap(({ actor }) =>
      actor?.startsWith(adminPrefix) ? [actor.slice(adminPrefix.length)] : [],
    ),
  );
  const admins =
    adminIds.size > 0
      ? await db.user.findMany({
          where: { id: { in: [...adminIds] } },
          select: { id: true, name: true },
        })
      : [];
  const adminNames = new Map(admins.map(({ id, name }) => [id, name]));
  const failedEmails = await findFailedOrderEmails(order);

  const point = order.pickupPoint as StoredPickupPoint | null;
  const buyer = readStoredBuyer(order);
  const { shipment } = order;
  // Newest first on the screen; refunds need them oldest first.
  const payments = order.payments.toReversed();
  return {
    id: order.id,
    number: order.number,
    status: order.status,
    createdAt: order.createdAt,
    paidAt: order.paidAt,
    paymentDeadlineAt: order.paymentDeadlineAt,
    customer: order.anonymizedAt
      ? null
      : {
          name: order.customerName,
          email: order.email,
          phone: order.phone,
          hasAccount: order.userId !== null,
          hasPage: order.user?.role !== Role.ADMIN,
        },
    shippingName: order.shippingName,
    deliveryLine: point?.name
      ? [point.name, formatAddress(point.address)].filter(Boolean).join(", ")
      : formatAddress(order.shippingAddress as Partial<PostalAddress> | null),
    estimatedDispatchDays: order.estimatedDispatchDays,
    shipment: shipment && {
      status: shipment.status,
      trackingNumber: shipment.trackingNumber,
      trackingUrl: shipment.trackingUrl,
      problem: parcelProblemOf({ status: order.status, shipment }, new Date()),
    },
    paymentMethod: order.paymentMethod,
    payments: payments.map(({ id, status, amountGross, createdAt }) => ({
      id,
      status,
      amountGross,
      createdAt,
    })),
    buyer: buyer && { ...buyer, address: formatAddress(buyer.address) },
    items: order.items,
    itemsGross: order.itemsGross,
    discounts: readOrderDiscounts(order),
    shippingGross: order.shippingGross,
    totalGross: order.totalGross,
    internalNote: order.internalNote ?? "",
    failedEmails: failedEmails.map(({ id, kind, updatedAt }) => ({
      id,
      kind,
      lastAttemptAt: updatedAt,
    })),
    actions: availableOrderActions(
      {
        status: order.status,
        paymentMethod: order.paymentMethod,
        transferGross:
          payments.find(({ provider }) => provider === manualPaymentProviderId)?.amountGross ??
          null,
        anonymized: order.anonymizedAt !== null,
        shippingBlock: shippingBlock(order.items, order.refunds),
        shipment,
      },
      { mockSwitch: isMockShipmentSwitchEnabled() },
    ),
    refunds: toAdminRefunds(order),
    invoices: toAdminInvoices(order),
    returns: order.returns,
    // The technical message stays here, except for the names of corrected fields.
    events: order.events.map(({ actor, message, ...event }) => ({
      ...event,
      fields: event.type === "ORDER_CORRECTED" ? correctedFieldsOf(message) : [],
      actor: describeActor(actor, adminNames),
    })),
  };
}

import { Role } from "@/generated/prisma/enums";
import { availableOrderActions } from "@/lib/admin/available-order-actions";
import { findFailedOrderEmails } from "@/lib/admin/order-emails";
import { adminRefundsSelect, toAdminRefunds } from "@/lib/admin/refunds";
import { db } from "@/lib/db";
import { readOrderDiscounts } from "@/lib/orders/order-discounts";
import { shippingBlock } from "@/lib/orders/refund-state";
import { manualPaymentProviderId } from "@/lib/payments/registry";
import { formatAddress } from "@/lib/shipping/address";
import { isMockShipmentSwitchEnabled } from "@/lib/shipping/mock-switch";
import type { PostalAddress } from "@/lib/shipping/types";
import type { AdminOrderDetails, OrderEventActor } from "@/lib/types/admin-orders";

type StoredPickupPoint = { name?: string; address?: Partial<PostalAddress> };
type StoredInvoice = { companyName?: string; nip?: string; address?: Partial<PostalAddress> };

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

// Everything the panel shows about one order. The caller has already checked the admin.
export async function getAdminOrder(number: number): Promise<AdminOrderDetails | null> {
  const order = await db.order.findUnique({
    where: { number },
    select: {
      ...adminRefundsSelect,
      id: true,
      number: true,
      paidAt: true,
      paymentDeadlineAt: true,
      anonymizedAt: true,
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
      wantsInvoice: true,
      invoiceData: true,
      itemsGross: true,
      discountGross: true,
      discountCode: true,
      promotionDiscounts: true,
      internalNote: true,
      shipment: {
        select: {
          status: true,
          trackingNumber: true,
          trackingUrl: true,
          provider: true,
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
        select: { id: true, type: true, actor: true, createdAt: true },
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
  const invoice = order.invoiceData as StoredInvoice | null;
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
    },
    paymentMethod: order.paymentMethod,
    payments: payments.map(({ id, status, amountGross, createdAt }) => ({
      id,
      status,
      amountGross,
      createdAt,
    })),
    invoice:
      order.wantsInvoice && invoice?.companyName && invoice.nip
        ? {
            companyName: invoice.companyName,
            nip: invoice.nip,
            address: formatAddress(invoice.address),
          }
        : null,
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
    returns: order.returns,
    events: order.events.map(({ actor, ...event }) => ({
      ...event,
      actor: describeActor(actor, adminNames),
    })),
  };
}

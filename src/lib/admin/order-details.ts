import { db } from "@/lib/db";
import { formatAddress } from "@/lib/shipping/address";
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
      id: true,
      number: true,
      status: true,
      createdAt: true,
      paidAt: true,
      paymentDeadlineAt: true,
      anonymizedAt: true,
      userId: true,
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
      shippingGross: true,
      totalGross: true,
      internalNote: true,
      shipment: { select: { status: true, trackingNumber: true, trackingUrl: true } },
      payments: {
        orderBy: { createdAt: "desc" },
        select: { id: true, status: true, amountGross: true, createdAt: true },
      },
      items: {
        orderBy: { id: "asc" },
        select: { id: true, name: true, sku: true, quantity: true, lineTotalGross: true },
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

  const point = order.pickupPoint as StoredPickupPoint | null;
  const invoice = order.invoiceData as StoredInvoice | null;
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
        },
    shippingName: order.shippingName,
    deliveryLine: point?.name
      ? [point.name, formatAddress(point.address)].filter(Boolean).join(", ")
      : formatAddress(order.shippingAddress as Partial<PostalAddress> | null),
    estimatedDispatchDays: order.estimatedDispatchDays,
    shipment: order.shipment,
    paymentMethod: order.paymentMethod,
    payments: order.payments,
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
    discountGross: order.discountGross,
    discountCode: order.discountCode,
    shippingGross: order.shippingGross,
    totalGross: order.totalGross,
    internalNote: order.internalNote ?? "",
    events: order.events.map(({ actor, ...event }) => ({
      ...event,
      actor: describeActor(actor, adminNames),
    })),
  };
}

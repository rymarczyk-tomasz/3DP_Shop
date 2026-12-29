import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import type { Prisma } from "@/generated/prisma/client";
import { ConsentType, ShippingCarrier } from "@/generated/prisma/enums";
import { recordAudit, type AuditActor } from "@/lib/admin/audit";
import { emailHmac as hashEmail, normalizeEmail, purposeHmac } from "@/lib/crypto";
import { db } from "@/lib/db";
import { readStoredBuyer, storedBuyerOf } from "@/lib/invoices/buyer";
import { buyerChangeBlock, buyerInvoicesSelect } from "@/lib/invoices/request";
import { queueForNewAddress, type NotificationTarget } from "@/lib/notifications/orders";
import { createOrderAccessToken } from "@/lib/orders/access-token";
import { lockOrder } from "@/lib/orders/lock-order";
import { correctableStatuses } from "@/lib/orders/status";
import { checkPickupPoint } from "@/lib/shipping/checkout-shipping";
import type { PickupPoint, PostalAddress } from "@/lib/shipping/types";
import type { OrderCorrectionField } from "@/lib/types/order-correction";
import type { OrderCorrectionData } from "@/lib/validation/order-correction";

// The owner puts right what the customer mistyped: who gets the parcel, how to reach them, where it
// goes and who the invoice is for. The delivery method and the amounts never change here.

export type CorrectionRefusal =
  | "not_found"
  // Changed by somebody else since the form was opened.
  | "order_changed"
  | "status_changed"
  | "customer_removed"
  | "already_shipped"
  // The broker has, or may have, the parcel with the old data.
  | "shipping_in_progress"
  | "invoice_exists"
  | "invoice_in_progress"
  | "pickup_point_not_found"
  | "pickup_points_unavailable";

export class OrderCorrectionError extends Error {
  constructor(readonly reason: CorrectionRefusal) {
    super(`Order correction refused: ${reason}`);
    this.name = "OrderCorrectionError";
  }
}

export const correctionSelect = {
  id: true,
  status: true,
  anonymizedAt: true,
  shippingLeaseUntil: true,
  shippingUncertainAt: true,
  shipment: { select: { id: true } },
  customerName: true,
  email: true,
  phone: true,
  shippingCarrier: true,
  shippingAddress: true,
  pickupPointId: true,
  pickupPoint: true,
  wantsInvoice: true,
  invoiceData: true,
  invoices: { select: buyerInvoicesSelect },
} satisfies Prisma.OrderSelect;

type CorrectableOrder = Prisma.OrderGetPayload<{ select: typeof correctionSelect }>;

export const goesToPoint = ({ shippingCarrier }: Pick<CorrectableOrder, "shippingCarrier">) =>
  shippingCarrier === ShippingCarrier.INPOST_LOCKER;

// Why nothing can be corrected, or null. After an unclear answer of the broker a retry may bring
// back the parcel it already has, so the data waits until that is settled.
export function correctionBlock(
  order: CorrectableOrder,
  now = new Date(),
): CorrectionRefusal | null {
  if (order.anonymizedAt) return "customer_removed";
  if (order.shipment) return "already_shipped";
  if (!correctableStatuses.includes(order.status)) return "status_changed";
  const asking = order.shippingLeaseUntil !== null && order.shippingLeaseUntil > now;
  return asking || order.shippingUncertainAt ? "shipping_in_progress" : null;
}

// The state the form was opened with. A keyed hash, so it says nothing about the customer.
export const correctionVersion = (order: CorrectableOrder): string =>
  purposeHmac(
    "order-correction-version",
    JSON.stringify([
      order.customerName,
      order.email,
      order.phone,
      order.shippingAddress,
      order.pickupPointId,
      order.wantsInvoice,
      order.invoiceData,
    ]),
  );

const postalOf = (address: unknown) => {
  const { street = "", postalCode = "", city = "" } = (address ?? {}) as Partial<PostalAddress>;
  return { street, postalCode, city };
};

const emptyCompany = { nip: "", companyName: "", address: postalOf(null) };

// What the form starts with, and what a correction is compared with.
export function correctableValues(order: CorrectableOrder) {
  const buyer = readStoredBuyer(order);
  return {
    contact: { name: order.customerName, email: order.email, phone: order.phone },
    address: goesToPoint(order) ? null : postalOf(order.shippingAddress),
    pickupPointId: goesToPoint(order) ? (order.pickupPointId ?? "") : null,
    invoice:
      order.wantsInvoice && buyerChangeBlock(order.invoices) === null
        ? {
            ...emptyCompany,
            ...(buyer && {
              nip: buyer.nip,
              companyName: buyer.companyName,
              address: postalOf(buyer.address),
            }),
          }
        : null,
  };
}

function changedFieldsOf(order: CorrectableOrder, data: OrderCorrectionData) {
  const before = correctableValues(order);
  const { contact, address, pickupPointId, invoice } = data;
  const changed: Record<OrderCorrectionField, boolean> = {
    name: contact.name !== before.contact.name,
    // The stored one is normalized already.
    email: normalizeEmail(contact.email) !== before.contact.email,
    phone: contact.phone !== before.contact.phone,
    address: address !== null && !isDeepStrictEqual(address, before.address),
    pickup_point: pickupPointId !== null && pickupPointId !== before.pickupPointId,
    invoice: invoice !== null && !isDeepStrictEqual(invoice, before.invoice),
  };
  return (Object.keys(changed) as OrderCorrectionField[]).filter((field) => changed[field]);
}

// Asked before the transaction, because the broker takes its time. An unchanged point is not asked
// about: the parcel can go there although the broker does not answer now.
async function findNewPoint(
  orderId: string,
  pickupPointId: string | null,
): Promise<PickupPoint | null> {
  if (pickupPointId === null) return null;
  const order = await db.order.findUnique({
    where: { id: orderId },
    select: { shippingCarrier: true, pickupPointId: true },
  });
  if (!order || !goesToPoint(order) || order.pickupPointId === pickupPointId) return null;
  const check = await checkPickupPoint(order.shippingCarrier, pickupPointId);
  if (check.kind === "found") return check.point;
  throw new OrderCorrectionError(
    check.kind === "unknown" ? "pickup_point_not_found" : "pickup_points_unavailable",
  );
}

type Tx = Prisma.TransactionClient;

// A new address means that the old one may belong to a stranger, who has the link to the order and
// may have found it in an account. Both stop working. An order placed inside an account stays
// there: its owner is the customer.
async function moveToNewEmail(tx: Tx, orderId: string, email: string, now: Date) {
  const { userId, emailHmac: oldHmac } = await tx.order.findUniqueOrThrow({
    where: { id: orderId },
    select: { userId: true, emailHmac: true },
  });
  const placedInAccount =
    userId !== null &&
    (await tx.orderEvent.count({
      where: { orderId, type: "CREATED", actor: `customer:${userId}` },
    })) > 0;
  const owner = {
    emailHmac: hashEmail(email),
    ...(placedInAccount ? {} : { userId: null }),
  };
  const access = createOrderAccessToken(now);
  await tx.order.update({
    where: { id: orderId },
    data: {
      ...owner,
      email,
      accessTokenHash: access.tokenHash,
      accessTokenEncrypted: access.tokenEncrypted,
      accessTokenExpiresAt: access.expiresAt,
    },
  });
  // The limit of a discount code and the record of the accepted terms follow the customer.
  await tx.discountRedemption.updateMany({ where: { orderId }, data: owner });
  await tx.consent.updateMany({
    where: { orderId, type: { in: [ConsentType.TERMS, ConsentType.PRIVACY] } },
    data: owner,
  });
  // A newsletter asked for with this order: nobody at the old address wanted it. A confirmed
  // subscription, or one asked for with another order, is that person's own and stays.
  const asked = await tx.consent.findMany({
    where: { emailHmac: oldHmac, type: ConsentType.NEWSLETTER, userId: null, granted: true },
    select: { orderId: true },
  });
  if (oldHmac && asked.length > 0 && asked.every((consent) => consent.orderId === orderId)) {
    await tx.newsletterSubscriber.deleteMany({ where: { emailHmac: oldHmac, confirmedAt: null } });
  }
}

export type CorrectionResult = {
  version: string;
  changed: OrderCorrectionField[];
  // To send after the transaction: what went to the old address goes to the new one.
  emails: NotificationTarget[];
};

export async function correctOrder(
  { orderId, version, values }: { orderId: string; version: string; values: OrderCorrectionData },
  { actorLabel, audit, now = new Date() }: { actorLabel: string; audit: AuditActor; now?: Date },
): Promise<CorrectionResult> {
  const newPoint = await findNewPoint(orderId, values.pickupPointId);
  return db.$transaction(async (tx) => {
    // Waits for a payment, a parcel or another correction, and reads what they left.
    if (!(await lockOrder(tx, orderId))) throw new OrderCorrectionError("not_found");
    const read = () =>
      tx.order.findUniqueOrThrow({ where: { id: orderId }, select: correctionSelect });
    const order = await read();
    const block = correctionBlock(order, now);
    if (block) throw new OrderCorrectionError(block);
    if (correctionVersion(order) !== version) throw new OrderCorrectionError("order_changed");
    const { contact, address, pickupPointId, invoice } = values;
    if (invoice) {
      const invoiceBlock = buyerChangeBlock(order.invoices);
      if (invoiceBlock === "invoice_exists" || invoiceBlock === "invoice_in_progress") {
        throw new OrderCorrectionError(invoiceBlock);
      }
    }
    const toPoint = goesToPoint(order);
    // A form of another delivery method or for an order without an invoice is not ours.
    if (
      toPoint !== (pickupPointId !== null) ||
      toPoint === (address !== null) ||
      (invoice && !order.wantsInvoice)
    ) {
      throw new OrderCorrectionError("order_changed");
    }

    const changed = changedFieldsOf(order, values);
    if (changed.length === 0) return { version, changed, emails: [] };
    const has = (field: OrderCorrectionField) => changed.includes(field);
    if (has("pickup_point") && !newPoint) throw new OrderCorrectionError("order_changed");
    await tx.order.update({
      where: { id: orderId },
      data: {
        customerName: contact.name,
        phone: contact.phone,
        ...(has("address") && address ? { shippingAddress: { ...address, country: "PL" } } : {}),
        ...(has("pickup_point") && newPoint
          ? { pickupPointId: newPoint.id, pickupPoint: newPoint }
          : {}),
        ...(has("invoice") && invoice ? { invoiceData: storedBuyerOf(invoice) } : {}),
      },
    });
    let emails: NotificationTarget[] = [];
    if (has("email")) {
      await moveToNewEmail(tx, orderId, normalizeEmail(contact.email), now);
      emails = await queueForNewAddress(tx, orderId, randomUUID());
    }
    // Only the names of the fields: neither the old data nor the new belongs in a log.
    await tx.orderEvent.create({
      data: { orderId, type: "ORDER_CORRECTED", message: changed.join(","), actor: actorLabel },
    });
    await recordAudit(tx, audit, {
      action: "order.correct",
      entityType: "Order",
      entityId: orderId,
      after: { changedFields: changed },
    });
    return { version: correctionVersion(await read()), changed, emails };
  });
}

import { randomBytes } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import {
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  ShippingCarrier,
} from "@/generated/prisma/enums";
import { db } from "@/lib/db";

// Orders of one admin suite, found again by the emailHmac the suite chose for itself.

export async function removeOrders(emailHmac: string): Promise<void> {
  const orders = await db.order.findMany({ where: { emailHmac }, select: { id: true } });
  const orderId = { in: orders.map(({ id }) => id) };
  const returns = await db.returnRequest.findMany({ where: { orderId }, select: { id: true } });
  await db.auditLog.deleteMany({
    where: { OR: [{ entityId: orderId }, { entityId: { in: returns.map(({ id }) => id) } }] },
  });
  await db.notification.deleteMany({ where: { orderId } });
  await db.invoice.deleteMany({ where: { orderId } });
  await db.refund.deleteMany({ where: { orderId } });
  await db.returnRequest.deleteMany({ where: { orderId } });
  await db.orderEvent.deleteMany({ where: { orderId } });
  await db.shipment.deleteMany({ where: { orderId } });
  await db.payment.deleteMany({ where: { orderId } });
  await db.orderItem.deleteMany({ where: { orderId } });
  await db.order.deleteMany({ where: { id: orderId } });
}

let counter = 0;

// Three holders for 100,00 zł after the discount (33,33 zł each, a grosz over), a stand for
// 50,00 zł and the delivery for 15,00 zł. Paid online through the mock operator.
export function createPaidOrder(
  { emailHmac, domain }: { emailHmac: string; domain: string },
  data: Partial<Prisma.OrderUncheckedCreateInput> = {},
) {
  const id = randomBytes(12).toString("hex");
  const item = (name: string, quantity: number, lineTotalGross: number) => ({
    id: `${id}-${name}`,
    sku: `REFUND-${name}`,
    name,
    quantity,
    unitGross: 5000,
    regularUnitGross: 5000,
    vatRate: 23,
    lineTotalGross,
    dispatchDays: 2,
  });
  return db.order.create({
    data: {
      id,
      status: OrderStatus.PAID,
      accessTokenHash: randomBytes(32).toString("hex"),
      accessTokenExpiresAt: new Date(Date.now() + 86_400_000),
      email: `klient.${++counter}.${Date.now()}@${domain}`,
      emailHmac,
      phone: "600100200",
      customerName: "Marek Wiśniewski",
      shippingCarrier: ShippingCarrier.INPOST_LOCKER,
      shippingName: "InPost Paczkomat",
      pickupPointId: "MCK01A",
      shippingGross: 1500,
      shippingVatRate: 23,
      itemsGross: 20_000,
      discountGross: 5000,
      totalGross: 16_500,
      estimatedDispatchDays: 2,
      paymentMethod: PaymentMethod.ONLINE,
      paidAt: new Date(),
      items: { create: [item("holder", 3, 10_000), item("stand", 1, 5000)] },
      payments: {
        create: {
          method: PaymentMethod.ONLINE,
          provider: "mock",
          externalId: `mock_${id}`,
          amountGross: 16_500,
          status: PaymentStatus.SUCCEEDED,
        },
      },
      ...data,
    },
    include: { payments: true },
  });
}

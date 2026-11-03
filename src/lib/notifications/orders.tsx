import { render } from "@react-email/render";
import type { ReactElement } from "react";
import { emailContent } from "@/content/pl/emails";
import { Prisma } from "@/generated/prisma/client";
import { NotificationKind, NotificationStatus } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { mailer } from "@/lib/email/mailer";
import { loadOrderEmailContext } from "@/lib/email/order-email-data";
import {
  AdminNoticeEmail,
  OrderCancelledEmail,
  OrderPaidEmail,
  OrderPlacedEmail,
  OrderShippedEmail,
} from "@/lib/email/order-emails";

export type DeliveryResult = "sent" | "skipped" | "failed";

type Composed = { to: string; subject: string; element: ReactElement };

function adminRecipient(): string {
  const to = process.env.ADMIN_NOTIFY_EMAIL;
  if (!to) {
    throw new Error("ADMIN_NOTIFY_EMAIL is not set");
  }
  return to;
}

async function compose(orderId: string, kind: NotificationKind): Promise<Composed> {
  const { order, email, shipment } = await loadOrderEmailContext(orderId);
  const { admin } = emailContent;
  switch (kind) {
    case NotificationKind.ORDER_PLACED:
      return {
        to: email,
        subject: emailContent.placed.subject(order.number),
        element: <OrderPlacedEmail order={order} />,
      };
    case NotificationKind.ORDER_PAID:
      return {
        to: email,
        subject: emailContent.paid.subject(order.number),
        element: <OrderPaidEmail order={order} />,
      };
    case NotificationKind.ORDER_CANCELLED:
      return {
        to: email,
        subject: emailContent.cancelled.subject(order.number),
        element: <OrderCancelledEmail order={order} />,
      };
    case NotificationKind.ORDER_SHIPPED:
      return {
        to: email,
        subject: emailContent.shipped.subject(order.number),
        element: (
          <OrderShippedEmail
            order={order}
            shipment={shipment ?? { trackingNumber: null, trackingUrl: null }}
          />
        ),
      };
    case NotificationKind.ADMIN_LATE_PAYMENT:
    case NotificationKind.ADMIN_AMOUNT_MISMATCH:
    case NotificationKind.ADMIN_DUPLICATE_PAYMENT: {
      const notice = {
        [NotificationKind.ADMIN_LATE_PAYMENT]: admin.latePayment,
        [NotificationKind.ADMIN_AMOUNT_MISMATCH]: admin.amountMismatch,
        [NotificationKind.ADMIN_DUPLICATE_PAYMENT]: admin.duplicatePayment,
      }[kind];
      const subject = notice.subject(order.number);
      return {
        to: adminRecipient(),
        subject,
        element: <AdminNoticeEmail subject={subject} body={notice.body(order.number)} />,
      };
    }
  }
}

async function findOrCreate(orderId: string, kind: NotificationKind) {
  const where = { orderId_kind: { orderId, kind } };
  try {
    return await db.notification.upsert({ where, create: { orderId, kind }, update: {} });
  } catch (error) {
    // Two callers created the row at once; the other one won.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return db.notification.findUniqueOrThrow({ where });
    }
    throw error;
  }
}

// Sends one order e-mail at most once. Every attempt claims the row by bumping `attempts`, so
// a parallel retry of the same e-mail backs off instead of sending a second copy.
export async function deliverNotification(
  orderId: string,
  kind: NotificationKind,
): Promise<DeliveryResult> {
  const row = await findOrCreate(orderId, kind);
  if (row.status === NotificationStatus.SENT) {
    return "skipped";
  }
  const { count } = await db.notification.updateMany({
    where: { id: row.id, attempts: row.attempts, status: { not: NotificationStatus.SENT } },
    data: { attempts: { increment: 1 } },
  });
  if (count === 0) {
    return "skipped";
  }

  try {
    const { to, subject, element } = await compose(orderId, kind);
    const [html, text] = await Promise.all([render(element), render(element, { plainText: true })]);
    await mailer.send({ to, subject, html, text });
    await db.notification.update({
      where: { id: row.id },
      data: { status: NotificationStatus.SENT, sentAt: new Date(), lastError: null },
    });
    return "sent";
  } catch (error) {
    // The error class and message only: SMTP errors can quote addresses, so the length is capped
    // and nothing else from the error is stored or logged.
    const reason =
      error instanceof Error ? `${error.name}: ${error.message}`.slice(0, 200) : "unknown";
    await db.notification.update({
      where: { id: row.id },
      data: { status: NotificationStatus.FAILED, lastError: reason },
    });
    console.error(`[notify] ${kind} failed for order ${orderId}`);
    return "failed";
  }
}

export const orderNotifications = {
  orderPlaced: (orderId: string) => deliverNotification(orderId, NotificationKind.ORDER_PLACED),
  orderPaid: (orderId: string) => deliverNotification(orderId, NotificationKind.ORDER_PAID),
  orderCancelled: (orderId: string) =>
    deliverNotification(orderId, NotificationKind.ORDER_CANCELLED),
  // Wired up in stage 9, when the shipping broker creates the parcel.
  orderShipped: (orderId: string) => deliverNotification(orderId, NotificationKind.ORDER_SHIPPED),
  adminLatePayment: (orderId: string) =>
    deliverNotification(orderId, NotificationKind.ADMIN_LATE_PAYMENT),
  adminPaymentProblem: (orderId: string, problem: "amount_mismatch" | "duplicate_payment") =>
    deliverNotification(
      orderId,
      problem === "amount_mismatch"
        ? NotificationKind.ADMIN_AMOUNT_MISMATCH
        : NotificationKind.ADMIN_DUPLICATE_PAYMENT,
    ),
};

// A failed e-mail must never undo an order or a payment. The row stays FAILED for the retry job.
export async function notifySafely(send: () => Promise<unknown>): Promise<void> {
  try {
    await send();
  } catch (error) {
    console.error("Order notification failed", error instanceof Error ? error.name : error);
  }
}

import { render } from "@react-email/render";
import type { ReactElement } from "react";
import { emailContent } from "@/content/pl/emails";
import { Prisma } from "@/generated/prisma/client";
import { NotificationKind, NotificationStatus, OrderStatus } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { formatPLN } from "@/lib/money";
import { EmailConfigError } from "@/lib/email/errors";
import { mailer } from "@/lib/email/mailer";
import { loadOrderEmailContext } from "@/lib/email/order-email-data";
import { orderNotificationKey, parcelFromKey, refundFromKey } from "@/lib/notifications/keys";
import {
  loadReturnEmailData,
  ReturnDecisionEmail,
  ReturnReceivedEmail,
} from "@/lib/email/return-emails";
import { returnsContent } from "@/content/pl/returns";
import { manualPaymentProviderId } from "@/lib/payments/registry";
import {
  AdminNoticeEmail,
  OrderCancelledEmail,
  OrderInProgressEmail,
  OrderPaidEmail,
  OrderPlacedEmail,
  OrderRefundedEmail,
  OrderShippedEmail,
} from "@/lib/email/order-emails";

export type DeliveryResult = "sent" | "skipped" | "failed";

type Composed = { to: string; subject: string; element: ReactElement };

export function adminRecipient(): string {
  const to = process.env.ADMIN_NOTIFY_EMAIL;
  if (!to) {
    throw new EmailConfigError("ADMIN_NOTIFY_EMAIL is not set");
  }
  return to;
}

// What one Notification row is about: an order, or a return request of that order.
export type NotificationTarget = {
  dedupeKey: string;
  orderId: string;
  kind: NotificationKind;
  returnRequestId: string | null;
};

async function compose({
  dedupeKey,
  orderId,
  kind,
  returnRequestId,
}: NotificationTarget): Promise<Composed> {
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
    case NotificationKind.ORDER_IN_PROGRESS:
      return {
        to: email,
        subject: emailContent.inProgress.subject(order.number),
        element: <OrderInProgressEmail order={order} />,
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
    case NotificationKind.ADMIN_UNRECORDED_PARCEL: {
      const subject = admin.unrecordedParcel.subject(order.number);
      const body = admin.unrecordedParcel.body(order.number, parcelFromKey(dedupeKey));
      return {
        to: adminRecipient(),
        subject,
        element: <AdminNoticeEmail subject={subject} body={body} />,
      };
    }
    case NotificationKind.ORDER_REFUNDED: {
      const refund = await db.refund.findUniqueOrThrow({
        where: { id: refundFromKey(dedupeKey).refundId },
        select: {
          amountGross: true,
          overpayment: true,
          payment: { select: { provider: true } },
          order: { select: { status: true } },
        },
      });
      const whole = refund.order.status === OrderStatus.REFUNDED && !refund.overpayment;
      return {
        to: email,
        subject: emailContent.refunded.subject(order.number, whole),
        element: (
          <OrderRefundedEmail
            order={order}
            refund={{
              amountGross: refund.amountGross,
              whole,
              byTransfer: refund.payment.provider === manualPaymentProviderId,
            }}
          />
        ),
      };
    }
    case NotificationKind.ADMIN_REFUND_PROBLEM: {
      const { refundId, problem = "failed" } = refundFromKey(dedupeKey);
      const refund = await db.refund.findUniqueOrThrow({
        where: { id: refundId },
        select: { amountGross: true },
      });
      const subject = admin.refundProblem.subject(order.number);
      const body = admin.refundProblem[problem](order.number, formatPLN(refund.amountGross));
      return {
        to: adminRecipient(),
        subject,
        element: <AdminNoticeEmail subject={subject} body={body} />,
      };
    }
    case NotificationKind.RETURN_ACCEPTED:
    case NotificationKind.RETURN_REJECTED: {
      if (!returnRequestId) throw new Error(`${kind} needs a return request`);
      const data = await loadReturnEmailData(returnRequestId, order.orderUrl);
      return {
        to: email,
        subject: returnsContent.email.decision.subject(data.number, data.orderNumber),
        element: (
          <ReturnDecisionEmail data={data} accepted={kind === NotificationKind.RETURN_ACCEPTED} />
        ),
      };
    }
    case NotificationKind.RETURN_RECEIVED:
    case NotificationKind.ADMIN_RETURN_RECEIVED: {
      if (!returnRequestId) throw new Error(`${kind} needs a return request`);
      const data = await loadReturnEmailData(returnRequestId, order.orderUrl);
      const { email: text, typeShort } = returnsContent;
      if (kind === NotificationKind.RETURN_RECEIVED) {
        return {
          to: email,
          subject: text.subject(data.number, data.orderNumber),
          element: <ReturnReceivedEmail data={data} />,
        };
      }
      const subject = text.admin.subject(data.number, data.orderNumber, typeShort[data.type]);
      return {
        to: adminRecipient(),
        subject,
        element: (
          <AdminNoticeEmail
            subject={subject}
            body={text.admin.body(data.number, data.orderNumber, typeShort[data.type])}
          />
        ),
      };
    }
  }
}

// Safe to store and to log: never the message of an SMTP error, which can quote the recipient.
export function describeDeliveryError(error: unknown): string {
  if (!(error instanceof Error)) return "unknown";
  // Our own configuration errors carry no personal data and say exactly what to fix.
  if (error instanceof EmailConfigError) return `${error.name}: ${error.message}`;
  const { code, responseCode } = error as Error & { code?: unknown; responseCode?: unknown };
  return [
    error.name,
    typeof code === "string" ? code : null,
    typeof responseCode === "number" ? responseCode : null,
  ]
    .filter((part) => part !== null)
    .join(" ");
}

async function findOrCreate(target: NotificationTarget) {
  const where = { dedupeKey: target.dedupeKey };
  try {
    return await db.notification.upsert({ where, create: target, update: {} });
  } catch (error) {
    // Two callers created the row at once; the other one won.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return db.notification.findUniqueOrThrow({ where });
    }
    throw error;
  }
}

// A sender that crashed mid-send leaves the row SENDING; after this it may be claimed again.
export const staleSendingMs = 2 * 60 * 1000;

// Sends one e-mail per dedupeKey at most once. A sender claims the row by moving it to SENDING in
// one conditional update, so parallel attempts, retries included, never send a second copy.
export async function deliver(
  target: NotificationTarget,
  now = new Date(),
): Promise<DeliveryResult> {
  const { orderId, kind } = target;
  const row = await findOrCreate(target);
  if (row.status === NotificationStatus.SENT) {
    return "skipped";
  }
  const { count } = await db.notification.updateMany({
    where: {
      id: row.id,
      ...stillTrueWhere,
      OR: [
        { status: { in: [NotificationStatus.PENDING, NotificationStatus.FAILED] } },
        {
          status: NotificationStatus.SENDING,
          updatedAt: { lt: new Date(now.getTime() - staleSendingMs) },
        },
      ],
    },
    data: { status: NotificationStatus.SENDING, attempts: { increment: 1 } },
  });
  if (count === 0) {
    return "skipped";
  }

  try {
    const { to, subject, element } = await compose(target);
    const [html, text] = await Promise.all([render(element), render(element, { plainText: true })]);
    // The order may have moved on since the claim. What is left is the time of the SMTP call
    // itself; closing that too would mean holding the order's row lock while the server answers.
    const stillTrue = await db.notification.count({ where: { id: row.id, ...stillTrueWhere } });
    if (stillTrue === 0) {
      await db.notification.update({
        where: { id: row.id },
        data: { status: NotificationStatus.PENDING },
      });
      return "skipped";
    }
    await mailer.send({ to, subject, html, text });
    await db.notification.update({
      where: { id: row.id },
      data: { status: NotificationStatus.SENT, sentAt: new Date(), lastError: null },
    });
    return "sent";
  } catch (error) {
    // SMTP replies can quote the recipient's address, so only the error class and its technical
    // codes are kept, never the message.
    const reason = describeDeliveryError(error);
    await db.notification.update({
      where: { id: row.id },
      data: { status: NotificationStatus.FAILED, lastError: reason },
    });
    console.error(`[notify] ${kind} failed for order ${orderId}: ${reason}`);
    return "failed";
  }
}

// An e-mail about a state the order has left would mislead the customer: a late payment brought a
// cancelled order back, or the parcel went out before "W realizacji" did.
export const stillTrueWhere = {
  NOT: [
    {
      kind: NotificationKind.ORDER_CANCELLED,
      order: { status: { not: OrderStatus.CANCELLED } },
    },
    {
      kind: NotificationKind.ORDER_IN_PROGRESS,
      order: { status: { not: OrderStatus.IN_PROGRESS } },
    },
  ],
} satisfies Prisma.NotificationWhereInput;

// Writes the row in the transaction of the change itself, so the retry job sends the e-mail even
// when the process stops right after the commit.
export async function queueOrderNotification(
  tx: Prisma.TransactionClient,
  orderId: string,
  kind: NotificationKind,
): Promise<void> {
  await tx.notification.createMany({
    data: [{ dedupeKey: orderNotificationKey(kind, orderId), orderId, kind }],
    skipDuplicates: true,
  });
}

export function deliverNotification(
  orderId: string,
  kind: NotificationKind,
  now = new Date(),
): Promise<DeliveryResult> {
  return deliver(
    { dedupeKey: orderNotificationKey(kind, orderId), orderId, kind, returnRequestId: null },
    now,
  );
}

// The rows already exist (createReturnRequest() queues them with the request).
export async function deliverReturnNotifications(returnRequestId: string): Promise<void> {
  const rows = await db.notification.findMany({
    where: { returnRequestId },
    select: { dedupeKey: true, orderId: true, kind: true, returnRequestId: true },
  });
  for (const row of rows) {
    await deliver(row);
  }
}

export const orderNotifications = {
  orderPlaced: (orderId: string) => deliverNotification(orderId, NotificationKind.ORDER_PLACED),
  orderPaid: (orderId: string) => deliverNotification(orderId, NotificationKind.ORDER_PAID),
  orderInProgress: (orderId: string) =>
    deliverNotification(orderId, NotificationKind.ORDER_IN_PROGRESS),
  orderCancelled: (orderId: string) =>
    deliverNotification(orderId, NotificationKind.ORDER_CANCELLED),
  // Sent by shipOrder() and recordManualShipment() once the parcel has a shipment.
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

import type { ReactElement } from "react";
import { invoiceProblemTexts } from "@/content/pl/admin-invoices";
import { emailContent } from "@/content/pl/emails";
import { Prisma } from "@/generated/prisma/client";
import { NotificationKind, NotificationStatus, OrderStatus } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { orderHref } from "@/lib/admin/order-paths";
import { formatPLN } from "@/lib/money";
import { EmailConfigError } from "@/lib/email/errors";
import { mailer, type MailAttachment } from "@/lib/email/mailer";
import { renderEmail } from "@/lib/email/render";
import { loadOrderDocuments } from "@/lib/legal/order-documents";
import { notificationRecipients, sendsNewOrderEmails } from "@/lib/settings/shop-details-store";
import { loadOrderEmailContext } from "@/lib/email/order-email-data";
import { loadInvoicePdf } from "@/lib/invoices/pdf";
import {
  firstNotificationKey,
  invoiceFromKey,
  orderNotificationKey,
  parcelFromKey,
  refundFromKey,
  resentNotificationKey,
} from "@/lib/notifications/keys";
import {
  loadReturnEmailData,
  ReturnDecisionEmail,
  ReturnReceivedEmail,
} from "@/lib/email/return-emails";
import { returnsContent } from "@/content/pl/returns";
import { manualPaymentProviderId } from "@/lib/payments/registry";
import { absoluteUrl } from "@/lib/seo/site";
import {
  parcelSilenceDays,
  returnedParcelWhere,
  stuckParcelWhere,
} from "@/lib/shipping/parcel-problem";
import {
  AdminNoticeEmail,
  InvoiceEmail,
  OrderCancelledEmail,
  OrderInProgressEmail,
  OrderPaidEmail,
  OrderPlacedEmail,
  OrderRefundedEmail,
  OrderShippedEmail,
} from "@/lib/email/order-emails";

const adminKinds = Object.values(NotificationKind).filter((kind) => kind.startsWith("ADMIN_"));

export type DeliveryResult = "sent" | "skipped" | "failed";

type Composed = {
  to: string | string[];
  subject: string;
  element: ReactElement;
  attachments?: MailAttachment[];
};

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
  const { order, email, isPaid, shipment, contract } = await loadOrderEmailContext(orderId);
  const { admin } = emailContent;
  switch (kind) {
    case NotificationKind.ORDER_PLACED:
      return {
        to: email,
        subject: emailContent.placed.subject(order.number),
        element: <OrderPlacedEmail order={order} documents={await loadOrderDocuments(contract)} />,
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
        to: await notificationRecipients(),
        subject,
        element: <AdminNoticeEmail subject={subject} body={notice.body(order.number)} />,
      };
    }
    case NotificationKind.ADMIN_NEW_ORDER:
    case NotificationKind.ADMIN_PARCEL_RETURNED:
    case NotificationKind.ADMIN_PARCEL_STUCK: {
      const { number } = order;
      const [notice, body] = {
        [NotificationKind.ADMIN_NEW_ORDER]: [
          admin.newOrder,
          admin.newOrder[isPaid ? "paid" : "transfer"](number, formatPLN(order.totalGross)),
        ] as const,
        [NotificationKind.ADMIN_PARCEL_RETURNED]: [
          admin.parcelReturned,
          admin.parcelReturned.body(number),
        ] as const,
        [NotificationKind.ADMIN_PARCEL_STUCK]: [
          admin.parcelStuck,
          admin.parcelStuck.body(number, parcelSilenceDays),
        ] as const,
      }[kind];
      const subject = notice.subject(number);
      const link = { url: absoluteUrl(orderHref(number)), label: admin.openOrder };
      return {
        to: await notificationRecipients(),
        subject,
        element: <AdminNoticeEmail subject={subject} body={body} link={link} />,
      };
    }
    case NotificationKind.ADMIN_UNRECORDED_PARCEL: {
      const subject = admin.unrecordedParcel.subject(order.number);
      const body = admin.unrecordedParcel.body(order.number, parcelFromKey(dedupeKey));
      return {
        to: await notificationRecipients(),
        subject,
        element: <AdminNoticeEmail subject={subject} body={body} />,
      };
    }
    case NotificationKind.ORDER_REFUNDED: {
      const { refundId, whole } = refundFromKey(dedupeKey);
      const refund = await db.refund.findUniqueOrThrow({
        where: { id: refundId },
        select: { amountGross: true, payment: { select: { provider: true } } },
      });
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
        to: await notificationRecipients(),
        subject,
        element: <AdminNoticeEmail subject={subject} body={body} />,
      };
    }
    case NotificationKind.INVOICE_READY: {
      const {
        kind: document,
        number,
        file,
      } = await loadInvoicePdf(invoiceFromKey(dedupeKey).invoiceId);
      return {
        to: email,
        subject: emailContent.invoice[document].subject(number, order.number),
        element: <InvoiceEmail order={order} invoice={{ kind: document, number }} />,
        attachments: [file],
      };
    }
    case NotificationKind.ADMIN_INVOICE_PROBLEM: {
      const { problem } = invoiceFromKey(dedupeKey);
      const subject = admin.invoiceProblem.subject(order.number);
      const body = admin.invoiceProblem.body(
        order.number,
        invoiceProblemTexts[problem ?? "refused"],
      );
      return {
        to: await notificationRecipients(),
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
        to: await notificationRecipients(),
        subject,
        element: (
          <AdminNoticeEmail
            subject={subject}
            body={text.admin.body(data.number, data.orderNumber, typeShort[data.type])}
          />
        ),
      };
    }
    case NotificationKind.REVIEW_REQUEST:
      // Only src/lib/reviews/request-email.tsx knows whether it may still go out.
      throw new Error("A review request is sent by its own job");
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
      ...stillTrueWhere(now),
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
    const { to, subject, element, attachments } = await compose(target);
    const message = await renderEmail(element);
    // The order may have moved on since the claim. What is left is the time of the SMTP call
    // itself; closing that too would mean holding the order's row lock while the server answers.
    const stillTrue = await db.notification.count({
      where: { id: row.id, ...stillTrueWhere(now) },
    });
    if (stillTrue === 0) {
      await db.notification.update({
        where: { id: row.id },
        data: { status: NotificationStatus.PENDING },
      });
      return "skipped";
    }
    await mailer.send({ to: [to].flat().join(", "), subject, ...message, attachments });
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
// cancelled order back, or the parcel went out before "W realizacji" did. The same for the owner:
// an order cancelled in the meantime, or a parcel that moves again.
export const stillTrueWhere = (now: Date) =>
  ({
    NOT: [
      {
        kind: NotificationKind.ORDER_CANCELLED,
        order: { status: { not: OrderStatus.CANCELLED } },
      },
      {
        kind: NotificationKind.ORDER_IN_PROGRESS,
        order: { status: { not: OrderStatus.IN_PROGRESS } },
      },
      {
        kind: NotificationKind.ADMIN_NEW_ORDER,
        order: { status: OrderStatus.CANCELLED },
      },
      {
        kind: NotificationKind.ADMIN_PARCEL_RETURNED,
        NOT: { order: returnedParcelWhere },
      },
      {
        kind: NotificationKind.ADMIN_PARCEL_STUCK,
        NOT: { order: stuckParcelWhere(now) },
      },
    ],
  }) satisfies Prisma.NotificationWhereInput;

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

// "Nowe zamówienie" to the owner, in the transaction that places a transfer order or pays an online
// one. The key lets it out once per order, however often the operator repeats a notification.
export async function queueNewOrderEmail(
  tx: Prisma.TransactionClient,
  orderId: string,
): Promise<void> {
  if (await sendsNewOrderEmails(tx)) {
    await queueOrderNotification(tx, orderId, NotificationKind.ADMIN_NEW_ORDER);
  }
}

// About a state the order has left, or about a parcel, which ends the time for corrections.
const notRepeated: readonly NotificationKind[] = [
  NotificationKind.ORDER_CANCELLED,
  NotificationKind.ORDER_SHIPPED,
];

// After the customer's address was corrected: everything that went to the old one goes to the new
// one too, the confirmation of the contract always. What still waits only gets its attempts back,
// because every e-mail reads the address when it is sent.
export async function queueForNewAddress(
  tx: Prisma.TransactionClient,
  orderId: string,
  correction: string,
): Promise<NotificationTarget[]> {
  await queueOrderNotification(tx, orderId, NotificationKind.ORDER_PLACED);
  const rows = await tx.notification.findMany({
    where: { orderId, kind: { notIn: [...adminKinds, ...notRepeated] } },
    orderBy: { createdAt: "asc" },
    select: { dedupeKey: true, orderId: true, kind: true, returnRequestId: true, status: true },
  });
  // Earlier corrections left copies; each e-mail goes out once more, not once per copy.
  const latest = new Map(rows.map((row) => [firstNotificationKey(row.dedupeKey), row]));
  const targets = [...latest.values()].map(({ status, ...target }) => {
    const gone = status === NotificationStatus.SENT || status === NotificationStatus.SENDING;
    return gone
      ? { ...target, dedupeKey: resentNotificationKey(target.dedupeKey, correction) }
      : target;
  });
  await tx.notification.createMany({ data: targets, skipDuplicates: true });
  await tx.notification.updateMany({
    where: {
      dedupeKey: { in: targets.map(({ dedupeKey }) => dedupeKey) },
      status: NotificationStatus.FAILED,
    },
    data: { status: NotificationStatus.PENDING, attempts: 0 },
  });
  return targets;
}

// Only when it was queued: the owner may have switched these e-mails off.
async function deliverQueued(orderId: string, kind: NotificationKind): Promise<DeliveryResult> {
  const queued = await db.notification.count({
    where: { dedupeKey: orderNotificationKey(kind, orderId) },
  });
  return queued > 0 ? deliverNotification(orderId, kind) : "skipped";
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

export async function deliverAll(targets: readonly NotificationTarget[]): Promise<void> {
  for (const target of targets) {
    await notifySafely(() => deliver(target));
  }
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
  adminNewOrder: (orderId: string) => deliverQueued(orderId, NotificationKind.ADMIN_NEW_ORDER),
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

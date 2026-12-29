import { OrderStatus, PaymentMethod, PaymentStatus } from "@/generated/prisma/enums";
import { reportProblem, reportRecovery } from "@/lib/alerts/store";
import { db } from "@/lib/db";
import { orderPagePath } from "@/lib/orders/order-path";
import { transitionOrder } from "@/lib/orders/status";
import { paymentNotifyUrl } from "@/lib/payments/notify-url";
import {
  configuredPaymentProviderId,
  getPaymentProvider,
  manualPaymentProviderId,
} from "@/lib/payments/registry";
import type { RegisterPaymentResult } from "@/lib/payments/types";
import { absoluteUrl } from "@/lib/seo/site";
import type { PaymentNext } from "@/lib/types/checkout";

export type StartPaymentInput = {
  orderId: string;
  // Builds the return address of the order page.
  accessToken: string;
  // Kept in memory only: never stored or logged.
  blikCode?: string;
  now?: Date;
};

// Records the payment and moves NEW to AWAITING_PAYMENT in one step. On a retry the order is
// already waiting and stays so.
async function recordPayment(
  order: { id: string; status: OrderStatus; totalGross: number; paymentMethod: PaymentMethod },
  provider: string,
  externalId: string | null,
): Promise<void> {
  await db.$transaction(async (tx) => {
    await tx.payment.create({
      data: {
        orderId: order.id,
        method: order.paymentMethod,
        provider,
        externalId,
        amountGross: order.totalGross,
      },
    });
    if (order.status === OrderStatus.NEW) {
      await transitionOrder(tx, {
        orderId: order.id,
        from: OrderStatus.NEW,
        to: OrderStatus.AWAITING_PAYMENT,
        actor: "system",
        eventType: "PAYMENT_STARTED",
        message: provider,
      });
    }
  });
}

// Step 5 of createOrder (docs/ARCHITECTURE.md, section 4), after the order transaction. Also the
// retry path: a failed start leaves the order NEW, and the customer can try again.
export async function startPayment({
  orderId,
  accessToken,
  blikCode,
  now = new Date(),
}: StartPaymentInput): Promise<PaymentNext> {
  const order = await db.order.findUniqueOrThrow({
    where: { id: orderId },
    select: {
      id: true,
      number: true,
      status: true,
      totalGross: true,
      paymentMethod: true,
      paymentDeadlineAt: true,
      email: true,
      customerName: true,
      payments: { where: { status: PaymentStatus.PENDING }, select: { provider: true } },
    },
  });

  const open = order.status === OrderStatus.NEW || order.status === OrderStatus.AWAITING_PAYMENT;
  if (!open || (order.paymentDeadlineAt && order.paymentDeadlineAt <= now)) {
    return { kind: "failed", reason: "declined" };
  }

  if (order.paymentMethod === PaymentMethod.BANK_TRANSFER) {
    if (!order.payments.some((payment) => payment.provider === manualPaymentProviderId)) {
      await recordPayment(order, manualPaymentProviderId, null);
    }
    return { kind: "bank_transfer" };
  }
  if (order.paymentMethod !== PaymentMethod.ONLINE && order.paymentMethod !== PaymentMethod.BLIK) {
    return { kind: "failed", reason: "provider_error" };
  }

  let providerId = configuredPaymentProviderId();
  let result: RegisterPaymentResult;
  try {
    const provider = getPaymentProvider();
    providerId = provider.id;
    result = await provider.registerPayment({
      orderId: order.id,
      orderNumber: order.number,
      amountGross: order.totalGross,
      currency: "PLN",
      method: order.paymentMethod,
      blikCode: order.paymentMethod === PaymentMethod.BLIK ? blikCode : undefined,
      // Only what the operator needs to process the payment (docs/SECURITY.md, section 5).
      customer: { email: order.email, name: order.customerName },
      description: `Zamówienie ${order.number}`,
      returnUrl: absoluteUrl(orderPagePath(accessToken)),
      notifyUrl: paymentNotifyUrl(provider.id),
    });
  } catch (error) {
    console.error(
      `Payment start failed for order ${order.id}`,
      error instanceof Error ? error.message : error,
    );
    result = { kind: "failed", reason: "provider_error" };
  }

  // A wrong BLIK code is the customer's; the operator answered.
  const operatorFailed = result.kind === "failed" && result.reason === "provider_error";
  await (operatorFailed ? reportProblem("payments") : reportRecovery("payments"));

  if (result.kind === "failed") {
    await db.orderEvent.create({
      data: {
        orderId: order.id,
        type: "PAYMENT_START_FAILED",
        message: result.reason,
        actor: "system",
      },
    });
    return { kind: "failed", reason: result.reason };
  }

  await recordPayment(order, providerId, result.externalId);
  return result.kind === "redirect"
    ? { kind: "redirect", url: result.redirectUrl }
    : { kind: "blik_pending" };
}

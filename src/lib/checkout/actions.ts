"use server";

import { headers } from "next/headers";
import { findCartId } from "@/lib/cart/cart-store";
import { hmacSha256 } from "@/lib/crypto";
import { runAfterResponse } from "@/lib/after-response";
import { auth } from "@/lib/auth";
import { sendNewsletterConfirmation } from "@/lib/newsletter/emails";
import { createOrder } from "@/lib/orders/create-order";
import { notifySafely, orderNotifications } from "@/lib/notifications/orders";
import { startPayment, type StartPaymentInput } from "@/lib/orders/start-payment";
import { consumeRateLimits, type RateLimitRule } from "@/lib/rate-limit";
import { clientIpFrom } from "@/lib/request-ip";
import type { PaymentNext, PlaceOrderResult } from "@/lib/types/checkout";
import { placeOrderSchema } from "@/lib/validation/checkout";

const fifteenMinutes = 15 * 60 * 1000;
// Also limits BLIK guessing, since every BLIK attempt is an order submission.
const ordersPerCart: RateLimitRule = { limit: 5, windowMs: fifteenMinutes };
// Mobile networks put many customers behind one address, so the IP limit stays loose.
const ordersPerIp: RateLimitRule = { limit: 30, windowMs: 60 * 60 * 1000 };

async function sessionUserId(requestHeaders: Headers): Promise<string | null> {
  try {
    const session = await auth.api.getSession({ headers: requestHeaders });
    return session?.user.id ?? null;
  } catch {
    return null;
  }
}

// The order exists and its cart is empty by now, so whatever happens to the payment, the customer
// has to get to the order page, where the payment can be started again.
async function startPaymentSafely(input: StartPaymentInput): Promise<PaymentNext> {
  try {
    return await startPayment(input);
  } catch (error) {
    console.error(
      `Payment start failed for order ${input.orderId}`,
      error instanceof Error ? error.name : "unknown",
    );
    return { kind: "failed", reason: "provider_error" };
  }
}

// "Zamawiam i płacę". The form is validated again here; amounts come from the database only.
export async function placeOrder(input: unknown): Promise<PlaceOrderResult> {
  const cartId = await findCartId();
  if (!cartId) {
    return { ok: false, error: "empty_cart" };
  }

  // Counted before validation, so malformed submissions cost attempts too.
  const requestHeaders = await headers();
  const ip = clientIpFrom(requestHeaders);
  const limit = await consumeRateLimits([
    { key: `checkout:cart:${cartId}`, rule: ordersPerCart },
    ...(ip ? [{ key: `checkout:ip:${hmacSha256(ip)}`, rule: ordersPerIp }] : []),
  ]);
  if (!limit.allowed) {
    return { ok: false, error: "rate_limited" };
  }

  const parsed = placeOrderSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "invalid_input" };
  }
  const { data } = parsed;

  try {
    const created = await createOrder({
      data,
      cartId,
      userId: await sessionUserId(requestHeaders),
    });
    if (!created.ok) {
      return created;
    }

    const { order } = created;
    const payment = await startPaymentSafely({
      orderId: order.id,
      accessToken: order.accessToken,
      blikCode: data.payment.method === "BLIK" ? data.payment.blikCode : undefined,
    });
    await runAfterResponse(async () => {
      await notifySafely(() => orderNotifications.orderPlaced(order.id));
      // Queued only for a bank transfer.
      if (data.payment.method === "BANK_TRANSFER") {
        await notifySafely(() => orderNotifications.adminNewOrder(order.id));
      }
      if (data.consents.newsletter) {
        await notifySafely(() => sendNewsletterConfirmation(data.contact.email));
      }
    });
    return { ok: true, orderNumber: order.number, accessToken: order.accessToken, payment };
  } catch (error) {
    // No form data in the log: it holds personal data and possibly a BLIK code.
    console.error("placeOrder failed", error instanceof Error ? error.message : error);
    return { ok: false, error: "server_error" };
  }
}

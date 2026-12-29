"use server";

import { cookies, headers } from "next/headers";
import { z } from "zod";
import { runAfterResponse } from "@/lib/after-response";
import { hmacSha256, normalizeEmail } from "@/lib/crypto";
import { describeDeliveryError } from "@/lib/notifications/orders";
import { authorizeOrder, type OrderAccessRules } from "@/lib/orders/authorize-order";
import { cancelOrder } from "@/lib/orders/cancel";
import { findOrderIdByAccessToken } from "@/lib/orders/order-access";
import { sendOrderLink } from "@/lib/orders/order-link";
import { pendingOrderCookieConfig } from "@/lib/orders/pending-order-cookie";
import { startPayment } from "@/lib/orders/start-payment";
import { consumeRateLimits, type RateLimitRule } from "@/lib/rate-limit";
import { clientIpFrom } from "@/lib/request-ip";
import type { PaymentNext } from "@/lib/types/checkout";
import type { CancelOrderActionResult, OrderLinkResult } from "@/lib/types/orders";
import { orderLinkSchema } from "@/lib/validation/order-link";

const fifteenMinutes = 15 * 60 * 1000;
// Every retry may carry a BLIK code, so this also limits code guessing.
const retriesPerOrder: RateLimitRule = { limit: 5, windowMs: fifteenMinutes };
const retriesPerIp: RateLimitRule = { limit: 20, windowMs: 60 * 60 * 1000 };

const retryPaymentSchema = z.object({
  token: z.string().min(1).max(64),
  blikCode: z
    .string()
    .trim()
    .regex(/^\d{6}$/)
    .optional(),
});

export type RetryPaymentResult =
  | { ok: true; payment: PaymentNext }
  | { ok: false; error: "invalid_input" | "not_found" | "rate_limited" | "server_error" };

// "Zapłać ponownie" on the order page. The token is the only key: no order id is accepted.
export async function retryPayment(input: unknown): Promise<RetryPaymentResult> {
  const parsed = retryPaymentSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "invalid_input" };
  }
  const { token, blikCode } = parsed.data;

  const orderId = await findOrderIdByAccessToken(token);
  if (!orderId) {
    return { ok: false, error: "not_found" };
  }

  const ip = clientIpFrom(await headers());
  const limit = await consumeRateLimits([
    { key: `payment-retry:order:${orderId}`, rule: retriesPerOrder },
    ...(ip ? [{ key: `payment-retry:ip:${hmacSha256(ip)}`, rule: retriesPerIp }] : []),
  ]);
  if (!limit.allowed) {
    return { ok: false, error: "rate_limited" };
  }

  try {
    return { ok: true, payment: await startPayment({ orderId, accessToken: token, blikCode }) };
  } catch (error) {
    console.error("retryPayment failed", error instanceof Error ? error.message : error);
    return { ok: false, error: "server_error" };
  }
}

const hour = 60 * 60 * 1000;
// Every attempt may ask the payment operator.
const cancelRules: OrderAccessRules = {
  purpose: "order-cancel",
  perUser: { limit: 20, windowMs: hour },
  perToken: { limit: 10, windowMs: hour },
  perIp: { limit: 30, windowMs: hour },
};

// "Anuluj zamówienie" in the account and on the order page. Only an unpaid order, and only after
// the operator said that no payment came; a payment that comes later still revives the order.
export async function cancelOrderAction(target: unknown): Promise<CancelOrderActionResult> {
  try {
    const access = await authorizeOrder(target, cancelRules);
    if (!access.ok) return access;
    const result = await cancelOrder(access.orderId, { actorLabel: access.actorLabel });
    return result === "cancelled" ? { ok: true } : { ok: false, error: result };
  } catch (error) {
    console.error("cancelOrderAction failed", error instanceof Error ? error.name : "unknown");
    return { ok: false, error: "server_error" };
  }
}

// A mistyped number is common; guessing numbers for a known address is not.
const linksPerIp: RateLimitRule = { limit: 10, windowMs: hour };
const linksPerOrder: RateLimitRule = { limit: 5, windowMs: 24 * hour };

// /znajdz-zamowienie and /odstap-od-umowy: a guest asks for the link to an order. The answer never
// says whether the order exists. Everything that depends on it, the look-up included, happens
// after the response, so the time does not say it either. The link goes only to the address on
// the order.
export async function requestOrderLinkAction(input: unknown): Promise<OrderLinkResult> {
  const parsed = orderLinkSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid_input" };
  const { data } = parsed;
  try {
    const ip = clientIpFrom(await headers());
    const pair = hmacSha256(`${data.orderNumber}:${normalizeEmail(data.email)}`);
    const { allowed } = await consumeRateLimits([
      { key: `order-link:pair:${pair}`, rule: linksPerOrder },
      ...(ip ? [{ key: `order-link:ip:${hmacSha256(ip)}`, rule: linksPerIp }] : []),
    ]);
    if (!allowed) return { ok: false, error: "rate_limited" };
    await runAfterResponse(async () => {
      try {
        await sendOrderLink(data);
      } catch (error) {
        // No number and no address: the guest can ask again.
        console.error(`Order link not sent: ${describeDeliveryError(error)}`);
      }
    });
    return { ok: true };
  } catch (error) {
    console.error("requestOrderLinkAction failed", error instanceof Error ? error.name : "unknown");
    return { ok: false, error: "server_error" };
  }
}

// Called by the cart and checkout pages when the remembered order no longer waits for payment.
// Server Components cannot change cookies, so the page asks for it after rendering.
export async function clearPendingOrderCookie(): Promise<void> {
  // Same attributes as when it was set: a __Host- cookie is only replaced with Secure and path=/.
  const { name, options } = pendingOrderCookieConfig();
  (await cookies()).set(name, "", { ...options, maxAge: 0 });
}

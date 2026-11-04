"use server";

import { cookies, headers } from "next/headers";
import { z } from "zod";
import { hmacSha256 } from "@/lib/crypto";
import { findOrderIdByAccessToken } from "@/lib/orders/order-access";
import { pendingOrderCookieConfig } from "@/lib/orders/pending-order-cookie";
import { startPayment } from "@/lib/orders/start-payment";
import { consumeRateLimits, type RateLimitRule } from "@/lib/rate-limit";
import { clientIpFrom } from "@/lib/request-ip";
import type { PaymentNext } from "@/lib/types/checkout";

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

// Called by the cart and checkout pages when the remembered order no longer waits for payment.
// Server Components cannot change cookies, so the page asks for it after rendering.
export async function clearPendingOrderCookie(): Promise<void> {
  // Same attributes as when it was set: a __Host- cookie is only replaced with Secure and path=/.
  const { name, options } = pendingOrderCookieConfig();
  (await cookies()).set(name, "", { ...options, maxAge: 0 });
}

"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { authorizeUser } from "@/lib/account/guard";
import { runAfterResponse } from "@/lib/after-response";
import { hmacSha256 } from "@/lib/crypto";
import { db } from "@/lib/db";
import { deliverReturnNotifications, notifySafely } from "@/lib/notifications/orders";
import { findOrderIdByAccessToken } from "@/lib/orders/order-access";
import { consumeRateLimits, type RateLimitRule } from "@/lib/rate-limit";
import { clientIpFrom } from "@/lib/request-ip";
import { createReturnRequest } from "@/lib/returns/create-return";
import type { ReturnActionResult } from "@/lib/types/returns";
import { returnRequestSchema } from "@/lib/validation/returns";

const day = 24 * 60 * 60 * 1000;
const perAccount: RateLimitRule = { limit: 10, windowMs: day };
const perToken: RateLimitRule = { limit: 5, windowMs: day };
const perIp: RateLimitRule = { limit: 20, windowMs: day };

const orderNumberSchema = z.coerce.number().int().positive().max(2_147_483_647);

async function submit(orderId: string, input: unknown): Promise<ReturnActionResult> {
  const parsed = returnRequestSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid_input" };
  try {
    const result = await createReturnRequest(orderId, parsed.data);
    if (!result.ok) return result;
    // The rows are queued already; a failed send stays for the retry job.
    await runAfterResponse(() => notifySafely(() => deliverReturnNotifications(result.id)));
    return { ok: true, number: result.number };
  } catch (error) {
    // No form content in the log: the description may hold personal data.
    console.error("return request failed", error instanceof Error ? error.name : error);
    return { ok: false, error: "server_error" };
  }
}

// From /konto: the order must belong to the signed-in customer.
export async function createAccountReturnAction(
  orderNumber: unknown,
  input: unknown,
): Promise<ReturnActionResult> {
  const user = await authorizeUser();
  if (!user) return { ok: false, error: "unauthorized" };
  const limit = await consumeRateLimits([
    { key: `returns:user:${hmacSha256(user.id)}`, rule: perAccount },
  ]);
  if (!limit.allowed) return { ok: false, error: "rate_limited" };

  const number = orderNumberSchema.safeParse(orderNumber);
  if (!number.success) return { ok: false, error: "invalid_input" };
  const order = await db.order.findFirst({
    where: { number: number.data, userId: user.id },
    select: { id: true },
  });
  if (!order) return { ok: false, error: "not_found" };
  return submit(order.id, input);
}

// From the guest order page: the order link's token is the only proof of access.
export async function createGuestReturnAction(
  token: unknown,
  input: unknown,
): Promise<ReturnActionResult> {
  const value = typeof token === "string" ? token : "";
  const ip = clientIpFrom(await headers());
  // Counted before the token check, so guessing tokens costs attempts too.
  const limit = await consumeRateLimits([
    { key: `returns:token:${hmacSha256(value)}`, rule: perToken },
    ...(ip ? [{ key: `returns:ip:${hmacSha256(ip)}`, rule: perIp }] : []),
  ]);
  if (!limit.allowed) return { ok: false, error: "rate_limited" };

  const orderId = await findOrderIdByAccessToken(value);
  if (!orderId) return { ok: false, error: "not_found" };
  return submit(orderId, input);
}

import { headers } from "next/headers";
import { z } from "zod";
import { authorizeUser } from "@/lib/account/guard";
import { hmacSha256 } from "@/lib/crypto";
import { db } from "@/lib/db";
import { findOrderIdByAccessToken } from "@/lib/orders/order-access";
import { consumeRateLimits, type RateLimitRule } from "@/lib/rate-limit";
import { clientIpFrom } from "@/lib/request-ip";
import type { OrderAccessError } from "@/lib/types/orders";

const orderNumberSchema = z.coerce.number().int().positive().max(2_147_483_647);

const targetSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("account"), orderNumber: orderNumberSchema }),
  // Anything: a malformed token costs an attempt like a wrong one.
  z.object({ kind: z.literal("guest"), token: z.string().max(200).catch("") }),
]);

// The names of the limits: "<purpose>:user:", "<purpose>:token:" and "<purpose>:ip:".
export type OrderAccessRules = {
  purpose: string;
  perUser: RateLimitRule;
  perToken: RateLimitRule;
  perIp: RateLimitRule;
};

export type AuthorizedOrder =
  | { ok: true; orderId: string; actorLabel: string; userId: string | null }
  | { ok: false; error: OrderAccessError };

// The entry check of every customer action on one order, for the account and the guest page. An
// order number counts only with a session, and only for the owner's orders; a guest proves the
// access with the token of the order link.
export async function authorizeOrder(
  target: unknown,
  { purpose, perUser, perToken, perIp }: OrderAccessRules,
): Promise<AuthorizedOrder> {
  const parsed = targetSchema.safeParse(target);

  if (parsed.success && parsed.data.kind === "guest") {
    const { token } = parsed.data;
    const ip = clientIpFrom(await headers());
    // Counted before the token check, so guessing tokens costs attempts too.
    const { allowed } = await consumeRateLimits([
      { key: `${purpose}:token:${hmacSha256(token)}`, rule: perToken },
      ...(ip ? [{ key: `${purpose}:ip:${hmacSha256(ip)}`, rule: perIp }] : []),
    ]);
    if (!allowed) return { ok: false, error: "rate_limited" };
    const orderId = await findOrderIdByAccessToken(token);
    return orderId
      ? { ok: true, orderId, actorLabel: "guest", userId: null }
      : { ok: false, error: "not_found" };
  }

  const user = await authorizeUser();
  if (!user) return { ok: false, error: "unauthorized" };
  const { allowed } = await consumeRateLimits([
    { key: `${purpose}:user:${hmacSha256(user.id)}`, rule: perUser },
  ]);
  if (!allowed) return { ok: false, error: "rate_limited" };
  if (!parsed.success || parsed.data.kind !== "account") {
    return { ok: false, error: "invalid_input" };
  }
  const order = await db.order.findFirst({
    where: { number: parsed.data.orderNumber, userId: user.id },
    select: { id: true },
  });
  return order
    ? { ok: true, orderId: order.id, actorLabel: `customer:${user.id}`, userId: user.id }
    : { ok: false, error: "not_found" };
}

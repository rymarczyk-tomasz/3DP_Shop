"use server";

import { headers } from "next/headers";
import { hmacSha256 } from "@/lib/crypto";
import { authorizeOrder, type OrderAccessRules } from "@/lib/orders/authorize-order";
import { consumeRateLimits, type RateLimitRule } from "@/lib/rate-limit";
import { clientIpFrom } from "@/lib/request-ip";
import { saveReviews } from "@/lib/reviews/order-reviews";
import { withdrawReviewRequests } from "@/lib/reviews/request-consent";
import type { OrderTarget } from "@/lib/types/orders";
import type { ReviewActionResult, ReviewWithdrawalResult } from "@/lib/types/reviews";
import { reviewsSchema, withdrawalTokenSchema } from "@/lib/validation/reviews";

const hour = 60 * 60 * 1000;
const day = 24 * hour;

const accessRules: OrderAccessRules = {
  purpose: "reviews",
  perUser: { limit: 30, windowMs: day },
  perToken: { limit: 20, windowMs: day },
  perIp: { limit: 40, windowMs: day },
};
const withdrawalsPerIp: RateLimitRule = { limit: 30, windowMs: hour };

export async function submitReviewsAction(
  target: OrderTarget,
  input: unknown,
): Promise<ReviewActionResult> {
  try {
    const access = await authorizeOrder(target, accessRules);
    if (!access.ok) return access;
    const parsed = reviewsSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: "invalid_input" };
    return await saveReviews(access.orderId, parsed.data);
  } catch (error) {
    // The name only: the input is what the customer wrote.
    console.error("submitReviewsAction failed", error instanceof Error ? error.name : "unknown");
    return { ok: false, error: "server_error" };
  }
}

// The button behind the link. The link itself only opens a page, because mail scanners open it too.
export async function withdrawReviewRequestAction(input: unknown): Promise<ReviewWithdrawalResult> {
  const token = withdrawalTokenSchema.safeParse(input);
  if (!token.success) return { ok: false, error: "invalid_token" };
  try {
    const ip = clientIpFrom(await headers());
    const { allowed } = await consumeRateLimits(
      ip ? [{ key: `reviews:withdrawal:ip:${hmacSha256(ip)}`, rule: withdrawalsPerIp }] : [],
    );
    if (!allowed) return { ok: false, error: "rate_limited" };
    return (await withdrawReviewRequests(token.data))
      ? { ok: true }
      : { ok: false, error: "invalid_token" };
  } catch (error) {
    console.error(
      "withdrawReviewRequestAction failed",
      error instanceof Error ? error.name : "unknown",
    );
    return { ok: false, error: "server_error" };
  }
}

"use server";

import { headers } from "next/headers";
import { runAfterResponse } from "@/lib/after-response";
import { hmacSha256, normalizeEmail } from "@/lib/crypto";
import { sendUnsubscribeLink } from "@/lib/newsletter/emails";
import { confirmGuestNewsletter, unsubscribe } from "@/lib/newsletter/subscription";
import { describeDeliveryError } from "@/lib/notifications/orders";
import { consumeRateLimits, type RateLimitRule } from "@/lib/rate-limit";
import { clientIpFrom } from "@/lib/request-ip";
import type { NewsletterActionResult } from "@/lib/types/newsletter";
import { newsletterTokenSchema, unsubscribeRequestSchema } from "@/lib/validation/newsletter";

const hour = 60 * 60 * 1000;
const linksPerIp: RateLimitRule = { limit: 10, windowMs: hour };
const linksPerAddress: RateLimitRule = { limit: 3, windowMs: 24 * hour };
const buttonsPerIp: RateLimitRule = { limit: 30, windowMs: hour };

const ipCheck = async (purpose: string, rule: RateLimitRule) => {
  const ip = clientIpFrom(await headers());
  return ip ? [{ key: `newsletter:${purpose}:ip:${hmacSha256(ip)}`, rule }] : [];
};

// /newsletter: the link for someone who has no newsletter at hand. The answer never says whether the
// address is on the list. The look-up happens after the response, so the time does not say it either.
export async function requestUnsubscribeLinkAction(
  input: unknown,
): Promise<NewsletterActionResult> {
  const parsed = unsubscribeRequestSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid_input" };
  const { email } = parsed.data;
  try {
    const address = hmacSha256(normalizeEmail(email));
    const { allowed } = await consumeRateLimits([
      { key: `newsletter:link:address:${address}`, rule: linksPerAddress },
      ...(await ipCheck("link", linksPerIp)),
    ]);
    if (!allowed) return { ok: false, error: "rate_limited" };
    await runAfterResponse(async () => {
      try {
        await sendUnsubscribeLink(email);
      } catch (error) {
        console.error(`Unsubscribe link not sent: ${describeDeliveryError(error)}`);
      }
    });
    return { ok: true };
  } catch (error) {
    return failed("requestUnsubscribeLinkAction", error);
  }
}

// The buttons behind the links in e-mails. The links themselves only open a page, because mail
// scanners open them too.
export async function unsubscribeAction(token: unknown): Promise<NewsletterActionResult> {
  return runWithToken("unsubscribe", token, unsubscribe);
}

export async function confirmNewsletterAction(token: unknown): Promise<NewsletterActionResult> {
  return runWithToken("confirm", token, confirmGuestNewsletter);
}

async function runWithToken(
  purpose: string,
  input: unknown,
  run: (token: string) => Promise<boolean>,
): Promise<NewsletterActionResult> {
  const token = newsletterTokenSchema.safeParse(input);
  if (!token.success) return { ok: false, error: "invalid_token" };
  try {
    const { allowed } = await consumeRateLimits(await ipCheck(purpose, buttonsPerIp));
    if (!allowed) return { ok: false, error: "rate_limited" };
    return (await run(token.data)) ? { ok: true } : { ok: false, error: "invalid_token" };
  } catch (error) {
    return failed(`newsletter ${purpose}`, error);
  }
}

// The name only: the input holds an address or a token.
function failed(name: string, error: unknown): NewsletterActionResult {
  console.error(`${name} failed`, error instanceof Error ? error.name : "unknown");
  return { ok: false, error: "server_error" };
}

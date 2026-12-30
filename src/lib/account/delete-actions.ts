"use server";

import { updateTag } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { accountPaths } from "@/content/pl/account";
import {
  createDeletionToken,
  deleteAccount,
  findDeletionBlocker,
  type DeletionBlocker,
} from "@/lib/account/delete-account";
import { isDeletionToken } from "@/lib/account/deletion-token";
import { authorizeUser } from "@/lib/account/guard";
import { auth } from "@/lib/auth";
import { authEmails } from "@/lib/auth/emails";
import { credentialProviderId } from "@/lib/auth/roles";
import { catalogTag } from "@/lib/catalog/cached";
import { hmacSha256 } from "@/lib/crypto";
import { db } from "@/lib/db";
import { consumeRateLimits, type RateLimitRule } from "@/lib/rate-limit";
import { clientIpFrom } from "@/lib/request-ip";
import { absoluteUrl } from "@/lib/seo/site";

const hour = 60 * 60 * 1000;
const requestsPerAccount: RateLimitRule = { limit: 3, windowMs: hour };
const requestsPerIp: RateLimitRule = { limit: 10, windowMs: hour };
const confirmsPerAccount: RateLimitRule = { limit: 10, windowMs: 15 * 60 * 1000 };
const confirmsPerIp: RateLimitRule = { limit: 30, windowMs: 15 * 60 * 1000 };

export type DeletionActionError =
  | "unauthorized"
  | "rate_limited"
  | "wrong_password"
  | "invalid_token"
  | "server_error"
  | DeletionBlocker;

export type DeletionActionResult = { ok: true } | { ok: false; error: DeletionActionError };

async function withinLimits(
  purpose: string,
  userId: string,
  requestHeaders: Headers,
  perAccount: RateLimitRule,
  perIp: RateLimitRule,
): Promise<boolean> {
  const ip = clientIpFrom(requestHeaders);
  const { allowed } = await consumeRateLimits([
    { key: `account:${purpose}:user:${hmacSha256(userId)}`, rule: perAccount },
    ...(ip ? [{ key: `account:${purpose}:ip:${hmacSha256(ip)}`, rule: perIp }] : []),
  ]);
  return allowed;
}

// Step 1, from the settings: checks the blockers and the password, then e-mails a one-hour link.
// Nothing is deleted here.
export async function requestAccountDeletionAction(
  password: unknown,
): Promise<DeletionActionResult> {
  const requestHeaders = await headers();
  const user = await authorizeUser(requestHeaders);
  if (!user) return { ok: false, error: "unauthorized" };
  if (
    !(await withinLimits(
      "delete-request",
      user.id,
      requestHeaders,
      requestsPerAccount,
      requestsPerIp,
    ))
  ) {
    return { ok: false, error: "rate_limited" };
  }
  try {
    const blocker = await findDeletionBlocker(db, user.id);
    if (blocker) return { ok: false, error: blocker };

    // An account with a password proves it; Better Auth verifies it under the same limits as
    // every other password attempt (src/lib/auth/rate-limits.ts). A Google-only account has
    // none, and the link to its inbox is the proof.
    const credential = await db.account.findFirst({
      where: { userId: user.id, providerId: credentialProviderId, password: { not: null } },
      select: { id: true },
    });
    if (credential) {
      if (typeof password !== "string" || password.length === 0) {
        return { ok: false, error: "wrong_password" };
      }
      try {
        await auth.api.verifyPassword({ body: { password }, headers: requestHeaders });
      } catch (error) {
        const status = (error as { statusCode?: number }).statusCode;
        return { ok: false, error: status === 429 ? "rate_limited" : "wrong_password" };
      }
    }

    const token = await createDeletionToken(user.id);
    await authEmails.deleteAccountLink(
      user.email,
      absoluteUrl(`${accountPaths.deleteConfirm}?token=${token}`),
    );
    return { ok: true };
  } catch (error) {
    // Never the token or the address: only the error class.
    console.error("account deletion request failed", error instanceof Error ? error.name : error);
    return { ok: false, error: "server_error" };
  }
}

// Step 2, from the page behind the e-mail link: the signed-in owner confirms with the token.
export async function confirmAccountDeletionAction(token: unknown): Promise<DeletionActionResult> {
  const requestHeaders = await headers();
  const user = await authorizeUser(requestHeaders);
  if (!user) return { ok: false, error: "unauthorized" };
  if (
    !(await withinLimits(
      "delete-confirm",
      user.id,
      requestHeaders,
      confirmsPerAccount,
      confirmsPerIp,
    ))
  ) {
    return { ok: false, error: "rate_limited" };
  }
  if (!isDeletionToken(token)) return { ok: false, error: "invalid_token" };
  try {
    const result = await deleteAccount(user.id, token);
    if (!result.ok) return result;
    // The product pages may show a review with the name of the customer.
    updateTag(catalogTag);
    // The session rows are gone with the user; this clears the cookies of this browser.
    await auth.api.signOut({ headers: requestHeaders }).catch(() => undefined);
    await authEmails.accountDeleted(result.email).catch(() => undefined);
    return { ok: true };
  } catch (error) {
    console.error("account deletion failed", error instanceof Error ? error.name : error);
    return { ok: false, error: "server_error" };
  }
}

// What the confirmation button calls. Clearing the session cookies makes Next.js refresh the
// current page, which no longer has a session; redirecting from the server leaves no gap in
// which that refresh could send the customer to the sign-in page instead.
export async function confirmAccountDeletionAndLeaveAction(
  token: unknown,
): Promise<DeletionActionResult> {
  const result = await confirmAccountDeletionAction(token);
  if (!result.ok) return result;
  redirect(accountPaths.deleted);
}

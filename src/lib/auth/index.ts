import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { APIError, createAuthMiddleware, getSessionFromCtx } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { twoFactor } from "better-auth/plugins/two-factor";
import { ConsentType, Role } from "@/generated/prisma/enums";
import { watchAdminSignIn } from "@/lib/auth/admin-sign-in-alert";
import { authEmails } from "@/lib/auth/emails";
import { finishEmailChange } from "@/lib/auth/email-change";
import { readChangeEmailToken, verifyEmailSucceeded } from "@/lib/auth/email-change-token";
import { deviceCookieConfig } from "@/lib/auth/device-cookie";
import { deviceLabel } from "@/lib/auth/device-label";
import { hashBackupCode, hashBackupCodeList, readStoredBackupCodes } from "@/lib/auth/backup-codes";
import { checkPasswordLeak, passwordMaxLength, passwordMinLength } from "@/lib/auth/password-check";
import { hashPassword, needsRehash, verifyPassword } from "@/lib/auth/password-hash";
import { authRateChecks, consumeAuthRateLimits } from "@/lib/auth/rate-limits";
import { credentialProviderId } from "@/lib/auth/roles";
import { adminSessionMaxAgeMs } from "@/lib/auth/session-rules";
import {
  adoptGuestCart,
  attachGuestOrders,
  findKnownDevice,
  recordDeviceSignIn,
} from "@/lib/auth/sign-in-effects";
import { adoptGuestNewsletter } from "@/lib/newsletter/subscription";
import { cartCookieConfig } from "@/lib/cart/cart-cookie";
import { emailHmac } from "@/lib/crypto";
import { db } from "@/lib/db";
import { seenVersionsSchema } from "@/lib/validation/checkout";
import { currentLegalVersions } from "@/lib/legal/store";
import { clientIpFrom } from "@/lib/request-ip";
import { siteUrl } from "@/lib/seo/site";

// Better Auth (docs/ARCHITECTURE.md, "Logowanie Google"; docs/SECURITY.md, sections 2 and 3).

// Endpoints whose body carries a new password checked against Have I Been Pwned.
const newPasswordFields: Record<string, "password" | "newPassword"> = {
  "/sign-up/email": "password",
  "/reset-password": "newPassword",
  "/change-password": "newPassword",
};

function apiError(status: "TOO_MANY_REQUESTS" | "BAD_REQUEST" | "FORBIDDEN", code: string) {
  return new APIError(status, { code, message: code });
}

const googleClientId = process.env.GOOGLE_CLIENT_ID?.trim();
const googleClientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();

async function upgradePasswordHash(body: { email?: unknown; password?: unknown }) {
  if (typeof body.email !== "string" || typeof body.password !== "string") return;
  try {
    const account = await db.account.findFirst({
      where: { providerId: credentialProviderId, user: { email: body.email.trim().toLowerCase() } },
      select: { id: true, password: true },
    });
    if (!account?.password || !needsRehash(account.password)) return;
    await db.account.update({
      where: { id: account.id },
      data: { password: await hashPassword(body.password) },
    });
  } catch (error) {
    // The sign-in has already succeeded; the next one tries again.
    console.error("Password hash upgrade failed:", error instanceof Error ? error.message : error);
  }
}

async function roleOf(userId: string): Promise<Role | null> {
  const user = await db.user.findUnique({ where: { id: userId }, select: { role: true } });
  return user?.role ?? null;
}

type HookContext = Parameters<Parameters<typeof createAuthMiddleware>[0]>[0];

// Before /change-email: an account with a password confirms it, and an admin cannot change the
// address here, because the link to the new address signs in without the second factor.
async function checkEmailChange(ctx: HookContext, currentPassword: unknown) {
  const session = await getSessionFromCtx(ctx);
  if (!session) return; // Better Auth answers 401 itself.
  if (session.user.role === Role.ADMIN) {
    throw apiError("FORBIDDEN", "EMAIL_CHANGE_NOT_ALLOWED");
  }
  const credential = await db.account.findFirst({
    where: { userId: session.user.id, providerId: credentialProviderId },
    select: { password: true },
  });
  if (!credential?.password) return;
  const valid =
    typeof currentPassword === "string" &&
    (await verifyPassword({ hash: credential.password, password: currentPassword }));
  if (!valid) throw apiError("BAD_REQUEST", "INVALID_PASSWORD");
}

export const auth = betterAuth({
  appName: "3DP",
  baseURL: process.env.BETTER_AUTH_URL,
  // The shop's own address is the only origin allowed to call the auth endpoints with cookies.
  trustedOrigins: [siteUrl],
  // Limits live in the RateLimit table (src/lib/auth/rate-limits.ts, hooks.before), with the same
  // client IP as the checkout. Better Auth's own limiter is off: it counts in process memory and
  // reads the IP from headers differently, so two limiters would disagree.
  rateLimit: { enabled: false },
  // Not used by the shop, so not exposed: e-mail OTP (2FA is TOTP), OAuth token endpoints, and
  // Better Auth's account deletion: the account panel deletes accounts itself, in one
  // transaction with the order anonymisation (src/lib/account/delete-account.ts).
  disabledPaths: [
    "/two-factor/send-otp",
    "/two-factor/verify-otp",
    "/get-access-token",
    "/refresh-token",
    "/delete-user",
    "/delete-user/callback",
  ],
  database: prismaAdapter(db, { provider: "postgresql" }),
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: true,
    // No session at sign-up: the account starts after the e-mail is confirmed. This also makes
    // Better Auth answer an existing e-mail exactly like a new one.
    autoSignIn: false,
    minPasswordLength: passwordMinLength,
    maxPasswordLength: passwordMaxLength,
    resetPasswordTokenExpiresIn: 30 * 60,
    revokeSessionsOnPasswordReset: true,
    // argon2id in PHC format (src/lib/auth/password-hash.ts). Better Auth also hashes the typed
    // password for an unknown e-mail, so that path costs the same as a real account.
    password: { hash: hashPassword, verify: verifyPassword },
    async sendResetPassword({ user, url }) {
      await authEmails.resetPassword(user.email, url);
    },
    async onExistingUserSignUp({ user }) {
      await authEmails.existingAccount(user.email);
    },
    // The fake user returned for an existing e-mail has every field a real one has.
    customSyntheticUser: ({ coreFields, additionalFields, id }) => ({
      ...coreFields,
      twoFactorEnabled: false,
      ...additionalFields,
      id,
    }),
  },
  emailVerification: {
    sendOnSignUp: true,
    sendOnSignIn: false,
    autoSignInAfterVerification: false,
    expiresIn: 24 * 60 * 60,
    async sendVerificationEmail({ user, url }) {
      const noteFailure = (verificationEmailFailedAt: Date | null) =>
        // Not for the new address of a confirmed account (changeEmail below).
        db.user
          .updateMany({
            where: { id: user.id, emailVerified: false },
            data: { verificationEmailFailedAt },
          })
          .catch(() => console.error("The state of a confirmation e-mail was not saved"));
      try {
        await authEmails.verifyEmail(user.email, url);
      } catch (error) {
        await noteFailure(new Date());
        throw error;
      }
      await noteFailure(null);
    },
  },
  // Reset tokens and other verification identifiers are stored as hashes.
  verification: { storeIdentifier: "hashed" },
  socialProviders:
    googleClientId && googleClientSecret
      ? {
          google: {
            clientId: googleClientId,
            clientSecret: googleClientSecret,
            prompt: "select_account",
          },
        }
      : {},
  account: {
    // Automatic linking needs a verified e-mail on both sides (requireLocalEmailVerification
    // stays at its default true). No trustedProviders, no allowDifferentEmails.
    accountLinking: { enabled: true },
  },
  user: {
    // A link to the current address first, then one to the new address (stage 8b-2). The
    // rules around it (password, no admin, signing out elsewhere) are in hooks below.
    changeEmail: {
      enabled: true,
      async sendChangeEmailConfirmation({ user, newEmail, url }) {
        await authEmails.confirmEmailChange(user.email, newEmail, url);
      },
    },
    additionalFields: {
      phone: { type: "string", required: false, input: false },
      role: { type: "string", required: false, defaultValue: Role.CUSTOMER, input: false },
      marketingConsent: { type: "boolean", required: false, defaultValue: false, input: false },
    },
  },
  databaseHooks: {
    user: {
      create: {
        // Runs only for a really new account, never for an e-mail that already has one. The
        // e-mail form required the box (hooks.before); Google shows the same terms next to its
        // button.
        async after(user, context) {
          const source = context?.path === "/sign-up/email" ? "sign-up" : "sign-up-google";
          // The versions checked before the sign-up; Google brings none back.
          const body = context?.body as Record<string, unknown> | undefined;
          const seen =
            source === "sign-up" ? seenVersionsSchema.safeParse(body?.legalVersions).data : null;
          const legal = seen ?? (await currentLegalVersions());
          await db.consent.createMany({
            data: [
              {
                type: ConsentType.TERMS,
                granted: true,
                documentVersion: legal.terms,
                source,
                userId: user.id,
                emailHmac: emailHmac(user.email),
              },
              {
                type: ConsentType.PRIVACY,
                granted: true,
                documentVersion: legal.privacy,
                source,
                userId: user.id,
                emailHmac: emailHmac(user.email),
              },
            ],
          });
        },
      },
    },
    account: {
      create: {
        // An admin has only the password account: no Google, neither linked automatically
        // nor by hand.
        async before(account) {
          if (account.providerId === credentialProviderId) return;
          if ((await roleOf(account.userId)) === Role.ADMIN) return false;
        },
      },
    },
    session: {
      create: {
        async before(session, context) {
          const role = await roleOf(session.userId);
          // Covers an account linked to Google before it became ADMIN.
          if (role === Role.ADMIN && context?.path?.startsWith("/callback/")) return false;
          const now = Date.now();
          return {
            data: {
              ...session,
              // No raw IP and only a coarse device in the session row.
              ipAddress: null,
              userAgent: deviceLabel(session.userAgent),
              ...(role === Role.ADMIN
                ? {
                    expiresAt: new Date(
                      Math.min(session.expiresAt.getTime(), now + adminSessionMaxAgeMs),
                    ),
                  }
                : {}),
            },
          };
        },
      },
    },
  },
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      const body = (ctx.body ?? {}) as Record<string, unknown>;
      const ip = ctx.headers ? clientIpFrom(ctx.headers) : null;
      // /change-email names the new address; its limit counts per that address.
      const email =
        typeof body.email === "string"
          ? body.email
          : typeof body.newEmail === "string"
            ? body.newEmail
            : null;

      const knownDevice =
        ctx.path === "/sign-in/email" && email
          ? await findKnownDevice(email, ctx.getCookie(deviceCookieConfig().name))
          : null;
      const checks = authRateChecks(ctx.path, { email, ip, knownDevice });
      if (checks && !(await consumeAuthRateLimits(checks))) {
        throw apiError("TOO_MANY_REQUESTS", "RATE_LIMITED");
      }

      if (ctx.path === "/sign-up/email" && body.acceptTerms !== true) {
        throw apiError("BAD_REQUEST", "TERMS_REQUIRED");
      }
      // Accepted are the texts that were on the page, never ones published since.
      if (ctx.path === "/sign-up/email") {
        const seen = seenVersionsSchema.safeParse(body.legalVersions).data;
        const legal = await currentLegalVersions();
        if (seen?.terms !== legal.terms || seen.privacy !== legal.privacy) {
          throw apiError("BAD_REQUEST", "TERMS_CHANGED");
        }
      }

      const passwordField = newPasswordFields[ctx.path];
      const newPassword = passwordField ? body[passwordField] : undefined;
      if (
        typeof newPassword === "string" &&
        newPassword.length >= passwordMinLength &&
        (await checkPasswordLeak(newPassword)) === "compromised"
      ) {
        throw apiError("BAD_REQUEST", "PASSWORD_COMPROMISED");
      }

      if (ctx.path === "/change-password") {
        return { context: { body: { ...body, revokeOtherSessions: true } } };
      }
      if (ctx.path === "/change-email") {
        await checkEmailChange(ctx, body.currentPassword);
      }
      if (ctx.path === "/two-factor/verify-backup-code" && typeof body.code === "string") {
        return {
          context: { body: { ...body, code: hashBackupCode(body.code), trustDevice: false } },
        };
      }
      // A trusted device would skip the second factor for 30 days; the admin always gives it.
      if (ctx.path === "/two-factor/verify-totp") {
        return { context: { body: { ...body, trustDevice: false } } };
      }
    }),
    after: createAuthMiddleware(async (ctx) => {
      // The new address is confirmed: other sessions end and the old address is told.
      if (ctx.path === "/verify-email" && verifyEmailSucceeded(ctx.context.returned)) {
        const claims = readChangeEmailToken(ctx.query?.token);
        if (claims?.requestType === "change-email-verification" && claims.updateTo) {
          await finishEmailChange({
            oldEmail: claims.email,
            newEmail: claims.updateTo,
            keepSessionToken: ctx.context.newSession?.session.token ?? null,
          });
        }
      }

      // A correct password (a session, or the 2FA step) with an old or weaker hash: store a
      // new argon2id hash now, while the plain password is at hand.
      if (ctx.path === "/sign-in/email" && !(ctx.context.returned instanceof Error)) {
        await upgradePasswordHash(ctx.body as { email?: unknown; password?: unknown });
      }

      if (ctx.context.returned instanceof Error) {
        const { email } = (ctx.body ?? {}) as { email?: unknown };
        await watchAdminSignIn(ctx.path, email, ctx.context.returned);
      }

      const created = ctx.context.newSession;
      if (!created) return;
      const { user, session } = created;

      const device = deviceCookieConfig();
      try {
        const result = await recordDeviceSignIn({
          userId: user.id,
          email: user.email,
          cookieDeviceId: ctx.getCookie(device.name),
          device: session.userAgent ?? null,
        });
        ctx.setCookie(device.name, result.deviceId, device.options);
      } catch (error) {
        console.error("Device check failed:", error instanceof Error ? error.message : error);
      }

      const cart = cartCookieConfig();
      try {
        if ((await adoptGuestCart(user.id, ctx.getCookie(cart.name))) !== "none") {
          ctx.setCookie(cart.name, "", { ...cart.options, maxAge: 0 });
        }
        await attachGuestOrders(user);
      } catch (error) {
        console.error(
          "Cart or order hand-over failed:",
          error instanceof Error ? error.message : error,
        );
      }
      try {
        await adoptGuestNewsletter(user);
      } catch (error) {
        console.error("Newsletter hand-over failed:", error instanceof Error ? error.name : error);
      }
    }),
  },
  plugins: [
    twoFactor({
      issuer: "3DP",
      backupCodeOptions: {
        amount: 10,
        storeBackupCodes: { encrypt: hashBackupCodeList, decrypt: readStoredBackupCodes },
      },
      // 5 wrong codes lock the second factor of the account for 15 minutes.
      accountLockout: { enabled: true, maxFailedAttempts: 5, durationSeconds: 15 * 60 },
    }),
    // Must stay last: lets Server Actions set the auth cookies.
    nextCookies(),
  ],
});

export type AuthSession = typeof auth.$Infer.Session;

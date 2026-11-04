import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { twoFactor } from "better-auth/plugins/two-factor";
import { ConsentType, Role } from "@/generated/prisma/enums";
import { authEmails } from "@/lib/auth/emails";
import { deviceCookieConfig } from "@/lib/auth/device-cookie";
import { deviceLabel } from "@/lib/auth/device-label";
import { hashBackupCode, hashBackupCodeList, readStoredBackupCodes } from "@/lib/auth/backup-codes";
import { checkPasswordLeak, passwordMaxLength, passwordMinLength } from "@/lib/auth/password-check";
import { authRateChecks, consumeAuthRateLimits } from "@/lib/auth/rate-limits";
import { credentialProviderId } from "@/lib/auth/roles";
import { adminSessionMaxAgeMs } from "@/lib/auth/session-rules";
import { adoptGuestCart, attachGuestOrders, recordDeviceSignIn } from "@/lib/auth/sign-in-effects";
import { cartCookieConfig } from "@/lib/cart/cart-cookie";
import { db } from "@/lib/db";
import { legalDocumentVersions } from "@/lib/legal/versions";
import { clientIpFrom } from "@/lib/request-ip";
import { siteUrl } from "@/lib/seo/site";

// Better Auth (docs/ARCHITECTURE.md, "Logowanie Google"; docs/SECURITY.md, sections 2 and 3).

// Endpoints whose body carries a new password checked against Have I Been Pwned.
const newPasswordFields: Record<string, "password" | "newPassword"> = {
  "/sign-up/email": "password",
  "/reset-password": "newPassword",
  "/change-password": "newPassword",
};

function apiError(status: "TOO_MANY_REQUESTS" | "BAD_REQUEST", code: string) {
  return new APIError(status, { code, message: code });
}

const googleClientId = process.env.GOOGLE_CLIENT_ID?.trim();
const googleClientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();

async function roleOf(userId: string): Promise<Role | null> {
  const user = await db.user.findUnique({ where: { id: userId }, select: { role: true } });
  return user?.role ?? null;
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
      await authEmails.verifyEmail(user.email, url);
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
    additionalFields: {
      phone: { type: "string", required: false, input: false },
      role: { type: "string", required: false, defaultValue: Role.CUSTOMER, input: false },
      marketingConsent: { type: "boolean", required: false, defaultValue: false, input: false },
      deletedAt: { type: "date", required: false, input: false },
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
          await db.consent.createMany({
            data: [
              {
                type: ConsentType.TERMS,
                granted: true,
                documentVersion: legalDocumentVersions.terms,
                source,
                userId: user.id,
              },
              {
                type: ConsentType.PRIVACY,
                granted: true,
                documentVersion: legalDocumentVersions.privacy,
                source,
                userId: user.id,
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
      const email = typeof body.email === "string" ? body.email : null;

      const checks = authRateChecks(ctx.path, { email, ip });
      if (checks && !(await consumeAuthRateLimits(checks))) {
        throw apiError("TOO_MANY_REQUESTS", "RATE_LIMITED");
      }

      if (ctx.path === "/sign-up/email" && body.acceptTerms !== true) {
        throw apiError("BAD_REQUEST", "TERMS_REQUIRED");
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

import { hmacSha256, purposeHmac } from "@/lib/crypto";
import { consumeRateLimits, type RateLimitRule } from "@/lib/rate-limit";

// Limits for every Better Auth endpoint (docs/SECURITY.md, section 2), kept in the RateLimit
// table like the checkout limits. Better Auth's own limiter is off (src/lib/auth/index.ts).
// Every key carries a keyed hash, never an e-mail or an IP in plain form. The account limit stops
// guessing one password; the looser IP limits stop spraying many accounts from one address while
// customers behind one mobile network address can still sign in.

const minutes = (count: number) => count * 60 * 1000;

export const authRateRules = {
  signInAccount: { limit: 5, windowMs: minutes(15) },
  signInIp: { limit: 30, windowMs: minutes(15) },
  signUpIp: { limit: 10, windowMs: minutes(60) },
  emailLinkAccount: { limit: 3, windowMs: minutes(60) },
  emailLinkIp: { limit: 10, windowMs: minutes(60) },
  tokenIp: { limit: 30, windowMs: minutes(15) },
  oauthIp: { limit: 30, windowMs: minutes(15) },
  twoFactorIp: { limit: 20, windowMs: minutes(15) },
  passwordIp: { limit: 10, windowMs: minutes(15) },
  otherIp: { limit: 120, windowMs: minutes(15) },
} satisfies Record<string, RateLimitRule>;

export const authRateKeyPrefix = "auth:";

// Endpoints that ask for the account password inside a session; each call is a password guess.
const passwordProtected = new Set([
  "/change-password",
  "/verify-password",
  "/two-factor/enable",
  "/two-factor/disable",
  "/two-factor/generate-backup-codes",
  "/two-factor/get-totp-uri",
]);

// Polled by the header island or harmless; everything else has at least the general IP limit.
const unlimited = new Set(["/get-session", "/ok", "/error"]);

const emailKey = (purpose: string, email: string) =>
  `${authRateKeyPrefix}${purpose}:account:${purposeHmac("auth-rate-email", email.trim().toLowerCase())}`;
const ipKey = (purpose: string, ip: string) =>
  `${authRateKeyPrefix}${purpose}:ip:${hmacSha256(ip)}`;

type Check = { key: string; rule: RateLimitRule };

// The checks for one request to an auth endpoint (the route pattern, e.g. "/callback/:id"), or
// null for the few endpoints without a limit.
export function authRateChecks(
  path: string,
  {
    email,
    ip,
    knownDevice,
  }: {
    email?: string | null;
    ip?: string | null;
    // The hash of a device this account has signed in from (KnownDevice).
    knownDevice?: string | null;
  },
): Check[] | null {
  if (unlimited.has(path)) return null;
  const checks: Check[] = [];
  const byEmail = (purpose: string, rule: RateLimitRule) => {
    if (email) checks.push({ key: emailKey(purpose, email), rule });
  };
  const byIp = (purpose: string, rule: RateLimitRule) => {
    if (ip) checks.push({ key: ipKey(purpose, ip), rule });
  };

  switch (path) {
    case "/sign-in/email":
      // A counter of its own for a known device: whoever knows an e-mail can use up the attempts of
      // the account, and that must not keep the owner out of the panel.
      byEmail(knownDevice ? `sign-in-${knownDevice}` : "sign-in", authRateRules.signInAccount);
      byIp("sign-in", authRateRules.signInIp);
      return checks;
    case "/sign-up/email":
      byIp("sign-up", authRateRules.signUpIp);
      return checks;
    case "/request-password-reset":
    case "/send-verification-email":
      byEmail("email-link", authRateRules.emailLinkAccount);
      byIp("email-link", authRateRules.emailLinkIp);
      return checks;
    // Links from e-mails: a token in the URL or body.
    case "/reset-password":
    case "/reset-password/:token":
    case "/verify-email":
      byIp("token", authRateRules.tokenIp);
      return checks;
    case "/sign-in/social":
    case "/callback/:id":
    case "/link-social":
      byIp("oauth", authRateRules.oauthIp);
      return checks;
    // A link to an address plus a password check: both limits apply.
    case "/change-email":
      byEmail("email-link", authRateRules.emailLinkAccount);
      byIp("email-link", authRateRules.emailLinkIp);
      byIp("password", authRateRules.passwordIp);
      return checks;
    case "/two-factor/verify-totp":
    case "/two-factor/verify-backup-code":
      // Per account the two-factor plugin also locks after 5 wrong codes (accountLockout).
      byIp("two-factor", authRateRules.twoFactorIp);
      return checks;
  }
  if (passwordProtected.has(path)) {
    byIp("password", authRateRules.passwordIp);
    return checks;
  }
  byIp("other", authRateRules.otherIp);
  return checks;
}

export async function consumeAuthRateLimits(checks: Check[]): Promise<boolean> {
  if (checks.length === 0) return true;
  return (await consumeRateLimits(checks)).allowed;
}

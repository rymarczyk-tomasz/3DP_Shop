import { hmacSha256, purposeHmac } from "@/lib/crypto";
import { consumeRateLimits, type RateLimitRule } from "@/lib/rate-limit";

// Limits for the auth endpoints (docs/SECURITY.md, section 2), kept in the RateLimit table like
// the checkout limits. Every key carries a keyed hash, never an e-mail or an IP in plain form.
// The account limit stops guessing one password; the looser IP limit stops spraying many
// accounts from one address while customers behind one mobile network address can still sign in.

const minutes = (count: number) => count * 60 * 1000;

export const authRateRules = {
  signInAccount: { limit: 5, windowMs: minutes(15) },
  signInIp: { limit: 30, windowMs: minutes(15) },
  signUpIp: { limit: 10, windowMs: minutes(60) },
  emailLinkAccount: { limit: 3, windowMs: minutes(60) },
  emailLinkIp: { limit: 10, windowMs: minutes(60) },
  twoFactorIp: { limit: 20, windowMs: minutes(15) },
} satisfies Record<string, RateLimitRule>;

export const authRateKeyPrefix = "auth:";

const emailKey = (purpose: string, email: string) =>
  `${authRateKeyPrefix}${purpose}:account:${purposeHmac("auth-rate-email", email.trim().toLowerCase())}`;
const ipKey = (purpose: string, ip: string) =>
  `${authRateKeyPrefix}${purpose}:ip:${hmacSha256(ip)}`;

type Check = { key: string; rule: RateLimitRule };

// The checks for one request to an auth endpoint, or null when the path has no limit here.
export function authRateChecks(
  path: string,
  { email, ip }: { email?: string | null; ip?: string | null },
): Check[] | null {
  const checks: Check[] = [];
  const byEmail = (purpose: string, rule: RateLimitRule) => {
    if (email) checks.push({ key: emailKey(purpose, email), rule });
  };
  const byIp = (purpose: string, rule: RateLimitRule) => {
    if (ip) checks.push({ key: ipKey(purpose, ip), rule });
  };

  switch (path) {
    case "/sign-in/email":
      byEmail("sign-in", authRateRules.signInAccount);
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
    case "/two-factor/verify-totp":
    case "/two-factor/verify-backup-code":
      // Per account the two-factor plugin locks after 5 wrong codes (accountLockout).
      byIp("two-factor", authRateRules.twoFactorIp);
      return checks;
    default:
      return null;
  }
}

export async function consumeAuthRateLimits(checks: Check[]): Promise<boolean> {
  if (checks.length === 0) return true;
  return (await consumeRateLimits(checks)).allowed;
}

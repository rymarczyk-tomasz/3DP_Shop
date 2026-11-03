import { safeEqual } from "@/lib/crypto";

// Authorization: Bearer ${CRON_SECRET}, compared in constant time. A missing or short secret
// locks every job, so a misconfigured server never runs them unauthenticated.
export function isCronRequestAuthorized(
  authorization: string | null,
  secret: string | undefined = process.env.CRON_SECRET,
): boolean {
  if (!secret || secret.length < 16 || !authorization?.startsWith("Bearer ")) {
    return false;
  }
  return safeEqual(authorization.slice("Bearer ".length), secret);
}

import { safeEqual } from "@/lib/crypto";
import { db } from "@/lib/db";
import { hashOrderAccessToken, isOrderAccessToken } from "@/lib/orders/access-token";

// Guest access to /zamowienie/[token]. Returns null for a malformed, unknown or expired token.
export async function findOrderIdByAccessToken(
  token: string,
  now = new Date(),
): Promise<string | null> {
  if (!isOrderAccessToken(token)) {
    return null;
  }
  const tokenHash = hashOrderAccessToken(token);
  const order = await db.order.findUnique({
    where: { accessTokenHash: tokenHash },
    select: { id: true, accessTokenHash: true, accessTokenExpiresAt: true },
  });
  // The lookup already matched the hash. Comparing again in constant time keeps a timing
  // difference in the index from mattering (docs/SECURITY.md, section 3).
  if (!order || !safeEqual(order.accessTokenHash, tokenHash) || order.accessTokenExpiresAt <= now) {
    return null;
  }
  return order.id;
}

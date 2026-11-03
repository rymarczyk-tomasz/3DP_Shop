import { createHash, randomBytes } from "node:crypto";
import { decryptSecret, encryptSecret } from "@/lib/crypto";

export const orderAccessLifetimeDays = 90;

const tokenPattern = /^[A-Za-z0-9_-]{43}$/;

export type OrderAccessToken = {
  token: string;
  tokenHash: string;
  // Lets later e-mails link to the order. The retention job clears it at expiry.
  tokenEncrypted: string;
  expiresAt: Date;
};

export function orderPagePath(accessToken: string): string {
  return `/zamowienie/${accessToken}`;
}

export function hashOrderAccessToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function isOrderAccessToken(value: string | undefined): value is string {
  return value !== undefined && tokenPattern.test(value);
}

// 256 bits, base64url without padding. Only the hash and the encrypted token are stored.
export function createOrderAccessToken(now: Date): OrderAccessToken {
  const token = randomBytes(32).toString("base64url");
  return {
    token,
    tokenHash: hashOrderAccessToken(token),
    tokenEncrypted: encryptSecret(token),
    expiresAt: new Date(now.getTime() + orderAccessLifetimeDays * 24 * 60 * 60 * 1000),
  };
}

// The token for an e-mail link, while it is still valid.
export function readOrderAccessToken(
  order: {
    accessTokenEncrypted: string | null;
    accessTokenExpiresAt: Date;
  },
  now = new Date(),
): string | null {
  if (!order.accessTokenEncrypted || order.accessTokenExpiresAt <= now) {
    return null;
  }
  return decryptSecret(order.accessTokenEncrypted);
}

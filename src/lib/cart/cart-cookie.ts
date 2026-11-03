import { createHash, randomBytes } from "node:crypto";

export const cartLifetimeDays = 30;

const cartLifetimeSeconds = cartLifetimeDays * 24 * 60 * 60;
const tokenPattern = /^[A-Za-z0-9_-]{43}$/;

export type CartCookieConfig = {
  name: string;
  options: {
    httpOnly: true;
    secure: boolean;
    sameSite: "lax";
    path: "/";
    maxAge: number;
  };
};

// Safari on an iPhone drops Secure cookies sent over http://192.168.x.x, so only the development
// server uses a plain name without Secure. Every other environment, tests and `next start`
// included, gets the __Host- prefix, which browsers accept only with Secure, path=/ and no
// Domain. A missing or mistyped NODE_ENV therefore gets the strict cookie, never the loose one.
export function cartCookieConfig(
  nodeEnv: string | undefined = process.env.NODE_ENV,
): CartCookieConfig {
  const isDevelopment = nodeEnv === "development";
  return {
    name: isDevelopment ? "cart" : "__Host-cart",
    options: {
      httpOnly: true,
      secure: !isDevelopment,
      sameSite: "lax",
      path: "/",
      maxAge: cartLifetimeSeconds,
    },
  };
}

export function createCartToken(): string {
  // 256 bits, base64url without padding: 43 characters.
  return randomBytes(32).toString("base64url");
}

export function isCartToken(value: string | undefined): value is string {
  return value !== undefined && tokenPattern.test(value);
}

// The database keeps only the hash, so a leaked table does not hand out live carts.
export function hashCartToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function cartExpiry(now: Date): Date {
  return new Date(now.getTime() + cartLifetimeSeconds * 1000);
}

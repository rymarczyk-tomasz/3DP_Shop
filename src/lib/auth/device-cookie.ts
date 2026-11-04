import { randomBytes } from "node:crypto";
import { purposeHmac } from "@/lib/crypto";

// A random id that marks a browser as a device the user has signed in from. Only its keyed hash
// is stored (KnownDevice), so the database cannot link it back to the cookie.

export const deviceCookieLifetimeSeconds = 365 * 24 * 60 * 60;
const idPattern = /^[A-Za-z0-9_-]{43}$/;

// Same rules as the cart cookie (src/lib/cart/cart-cookie.ts).
export function deviceCookieConfig(nodeEnv: string | undefined = process.env.NODE_ENV) {
  const isDevelopment = nodeEnv === "development";
  return {
    name: isDevelopment ? "device" : "__Host-device",
    options: {
      httpOnly: true,
      secure: !isDevelopment,
      sameSite: "lax" as const,
      path: "/",
      maxAge: deviceCookieLifetimeSeconds,
    },
  };
}

export function isDeviceId(value: string | null | undefined): value is string {
  return typeof value === "string" && idPattern.test(value);
}

export function createDeviceId(): string {
  return randomBytes(32).toString("base64url");
}

export function hashDeviceId(id: string): string {
  return purposeHmac("known-device", id);
}

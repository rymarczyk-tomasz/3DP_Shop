import { randomBytes } from "node:crypto";
import { purposeHmac, safeEqual } from "@/lib/crypto";

// The owner approves access within this time after `npm run <provider>:connect`.
export const oauthStateTtlMs = 10 * 60 * 1000;

// CSRF protection of an OAuth callback. Only whoever holds ENCRYPTION_KEY can start a
// connection, so a link from someone else cannot attach the shop to their account.
// Format: "<expiry ms>.<nonce>.<mac>".
export function createOAuthState(provider: string, now = new Date()): string {
  const payload = `${now.getTime() + oauthStateTtlMs}.${randomBytes(16).toString("base64url")}`;
  return `${payload}.${purposeHmac(`oauth-state:${provider}`, payload)}`;
}

export function verifyOAuthState(provider: string, state: string, now = new Date()): boolean {
  const [expiry, nonce, mac, ...rest] = state.split(".");
  if (!expiry || !nonce || !mac || rest.length > 0 || !/^\d+$/.test(expiry)) {
    return false;
  }
  const expected = purposeHmac(`oauth-state:${provider}`, `${expiry}.${nonce}`);
  return safeEqual(mac, expected) && Number(expiry) > now.getTime();
}

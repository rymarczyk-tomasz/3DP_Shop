import type { AnalyticsConfig } from "./config";

// The visitor's choice about analytics, in a cookie the browser script reads. The server sets it
// (POST /api/consent) and records the same choice in Consent under the same random id.

// Raise it when the question or its purpose changes: everyone is then asked again.
// TODO(owner): the wording in src/content/pl/cookies.ts waits for the lawyer.
const questionVersion = "2026-12-draft";

export const consentVersion = ({ provider }: AnalyticsConfig) => `${questionVersion}-${provider}`;

export const consentLifetimeSeconds = 180 * 24 * 60 * 60;

export type ConsentChoice = { version: string; granted: boolean; id: string };

const cookiePattern = /^([\w-]{1,40})\.(granted|denied)\.([0-9a-f-]{36})$/;

export function parseConsent(value: string | undefined): ConsentChoice | null {
  const [, version, state, id] = cookiePattern.exec(value ?? "") ?? [];
  return version && id ? { version, granted: state === "granted", id } : null;
}

export const consentValue = ({ version, granted, id }: ConsentChoice) =>
  `${version}.${granted ? "granted" : "denied"}.${id}`;

// The same names and Secure rule as the cart cookie (src/lib/cart/cart-cookie.ts), but readable by
// the script: the shop layout is static, so only the browser can tell whether to ask.
export function consentCookieConfig(nodeEnv: string | undefined = process.env.NODE_ENV) {
  const isDevelopment = nodeEnv === "development";
  return {
    name: isDevelopment ? "consent" : "__Host-consent",
    options: {
      httpOnly: false,
      secure: !isDevelopment,
      sameSite: "lax" as const,
      path: "/",
      maxAge: consentLifetimeSeconds,
    },
  };
}

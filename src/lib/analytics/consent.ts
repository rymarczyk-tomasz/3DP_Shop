import type { AnalyticsConfig } from "./config";

// The visitor's choice about analytics, in a cookie the browser script reads. The server sets it
// (POST /api/consent) and records the same choice in Consent under the same random id.

// Raise it when the question or its purpose changes: everyone is then asked again.
// TODO(owner): the wording in src/content/pl/cookies.ts waits for the lawyer.
const questionVersion = "2026-12-draft";

export const consentVersion = ({ provider }: AnalyticsConfig) => `${questionVersion}-${provider}`;

export const consentLifetimeSeconds = 180 * 24 * 60 * 60;

// `unsaved`: a withdrawal the browser already obeys and the server has not recorded yet.
export type ConsentChoice = { version: string; granted: boolean; id: string; unsaved?: true };

const cookiePattern = /^([\w-]{1,40})\.(granted|denied|unsaved)\.([0-9a-f-]{36})$/;

export function parseConsent(value: string | undefined): ConsentChoice | null {
  const [, version, state, id] = cookiePattern.exec(value ?? "") ?? [];
  if (!version || !id) return null;
  return {
    version,
    granted: state === "granted",
    id,
    ...(state === "unsaved" ? { unsaved: true } : {}),
  };
}

export function consentValue({ version, granted, id, unsaved }: ConsentChoice): string {
  const refused = unsaved ? "unsaved" : "denied";
  return `${version}.${granted ? "granted" : refused}.${id}`;
}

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

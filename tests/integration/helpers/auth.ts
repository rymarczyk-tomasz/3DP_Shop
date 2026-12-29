import { currentLegalVersions } from "@/lib/legal/store";
import { createHmac } from "node:crypto";
import { vi } from "vitest";
import { auth } from "@/lib/auth";
import { authEmails } from "@/lib/auth/emails";
import { db } from "@/lib/db";

// Shared by the stage 8 auth tests. Each test signs in from its own documentation-range IP, so
// the per-IP limits of one test never reach another.

let ipCounter = 0;
export const nextIp = () => `198.51.100.${(++ipCounter % 250) + 1}`;

export const origin = process.env.BETTER_AUTH_URL ?? "http://localhost:3000";

export function requestHeaders({
  ip = nextIp(),
  cookie,
  userAgent = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36",
}: { ip?: string; cookie?: string; userAgent?: string } = {}): Headers {
  const headers = new Headers({ "x-forwarded-for": ip, "user-agent": userAgent, origin });
  if (cookie) headers.set("cookie", cookie);
  return headers;
}

export function cookiesFrom(headers: Headers): string {
  return headers
    .getSetCookie()
    .map((value) => value.split(";")[0] ?? "")
    .filter((pair) => pair && !pair.endsWith("="))
    .join("; ");
}

export function mergeCookies(...parts: string[]): string {
  const jar = new Map<string, string>();
  for (const part of parts) {
    for (const pair of part.split("; ").filter(Boolean)) {
      const [name] = pair.split("=");
      jar.set(name!, pair);
    }
  }
  return [...jar.values()].join("; ");
}

// Captures the links of account e-mails instead of sending them.
export function captureAuthEmails() {
  const sent = {
    verify: [] as { to: string; url: string }[],
    reset: [] as { to: string; url: string }[],
    existing: [] as string[],
    newDevice: [] as string[],
  };
  vi.spyOn(authEmails, "verifyEmail").mockImplementation(async (to, url) => {
    sent.verify.push({ to, url });
  });
  vi.spyOn(authEmails, "resetPassword").mockImplementation(async (to, url) => {
    sent.reset.push({ to, url });
  });
  vi.spyOn(authEmails, "existingAccount").mockImplementation(async (to) => {
    sent.existing.push(to);
  });
  vi.spyOn(authEmails, "newDevice").mockImplementation(async (to) => {
    sent.newDevice.push(to);
  });
  return sent;
}

export async function signUp(email: string, password: string, ip = nextIp()) {
  return auth.api.signUpEmail({
    body: {
      name: "Jan Testowy",
      email,
      password,
      acceptTerms: true,
      legalVersions: await currentLegalVersions(),
    } as never,
    headers: requestHeaders({ ip }),
  });
}

// Opens the verification link the way a browser would.
export async function openLink(url: string, cookie?: string): Promise<Response> {
  return auth.handler(new Request(url, { headers: requestHeaders({ cookie }) }));
}

export async function signIn(
  email: string,
  password: string,
  options: { ip?: string; cookie?: string; userAgent?: string } = {},
) {
  const { headers, response } = await auth.api.signInEmail({
    body: { email, password },
    headers: requestHeaders(options),
    returnHeaders: true,
  });
  return { response, cookie: cookiesFrom(headers), setCookies: headers.getSetCookie() };
}

export async function errorOf(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (error) {
    const e = error as { statusCode?: number; status?: string; body?: { code?: string } };
    return { status: e.statusCode, code: e.body?.code };
  }
  throw new Error("Expected the call to fail");
}

export async function removeUsers(emailSuffix: string) {
  const users = await db.user.findMany({
    where: { email: { endsWith: emailSuffix } },
    select: { id: true },
  });
  const ids = users.map((user) => user.id);
  await db.consent.deleteMany({ where: { userId: { in: ids } } });
  await db.cart.deleteMany({ where: { userId: { in: ids } } });
  await db.user.deleteMany({ where: { id: { in: ids } } });
}

// RFC 6238 TOTP (SHA-1, 6 digits, 30 s), the way authenticator apps compute it.
export function totpFromUri(uri: string, at = Date.now()): string {
  const secret = new URL(uri).searchParams.get("secret") ?? "";
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const char of secret.replace(/=+$/, "").toUpperCase()) {
    bits += alphabet.indexOf(char).toString(2).padStart(5, "0");
  }
  const bytes = Buffer.from((bits.match(/.{8}/g) ?? []).map((byte) => Number.parseInt(byte, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(at / 1000 / 30)));
  const hmac = createHmac("sha1", bytes).update(counter).digest();
  const offset = hmac[hmac.length - 1]! & 0x0f;
  const code = (hmac.readUInt32BE(offset) & 0x7fffffff) % 1_000_000;
  return String(code).padStart(6, "0");
}

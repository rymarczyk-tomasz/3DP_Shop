import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { Role } from "@/generated/prisma/enums";
import { auth } from "@/lib/auth";
import * as passwordCheck from "@/lib/auth/password-check";
import { grantAdminRole } from "@/lib/auth/roles";
import { db } from "@/lib/db";
import {
  captureAuthEmails,
  cookiesFrom,
  openLink,
  origin,
  removeUsers,
  requestHeaders,
  signUp,
} from "./helpers/auth";

// Google is a stubbed fetch: the token endpoint returns an id_token for the profile below, the
// way Better Auth reads it (decodeJwt of the id_token). No real Google account is involved.

const domain = "auth-google.example.com";
const password = "Google-test-password-1";
let counter = 0;
let sent: ReturnType<typeof captureAuthEmails>;

type GoogleProfile = { sub: string; email: string; email_verified: boolean; name: string };

function base64url(value: object) {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

function stubGoogle(profile: GoogleProfile) {
  const idToken = `${base64url({ alg: "RS256", kid: "test" })}.${base64url({
    ...profile,
    iss: "https://accounts.google.com",
    aud: process.env.GOOGLE_CLIENT_ID,
    iat: Math.floor(Date.now() / 1000),
    exp: Math.floor(Date.now() / 1000) + 3600,
  })}.signature`;
  vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
    const url = input instanceof Request ? input.url : input.toString();
    if (url.startsWith("https://oauth2.googleapis.com/token")) {
      return Response.json({
        access_token: "test-access-token",
        id_token: idToken,
        token_type: "Bearer",
        expires_in: 3600,
        scope: "openid email profile",
      });
    }
    throw new Error(`Unexpected request in the Google stub: ${url}`);
  });
}

// The whole browser round trip: start, Google's redirect back with a code, the callback.
async function googleSignIn(profile: GoogleProfile) {
  stubGoogle(profile);
  const { headers, response } = await auth.api.signInSocial({
    body: { provider: "google", callbackURL: "/konto", errorCallbackURL: "/logowanie" },
    headers: requestHeaders(),
    returnHeaders: true,
  });
  const state = new URL(response.url!).searchParams.get("state")!;
  const callback = await auth.handler(
    new Request(`${origin}/api/auth/callback/google?code=test-code&state=${state}`, {
      headers: requestHeaders({ cookie: cookiesFrom(headers) }),
    }),
  );
  const location = callback.headers.get("location") ?? "";
  const sessionCookie = callback.headers
    .getSetCookie()
    .some((cookie) => cookie.includes("session_token=") && !cookie.includes("Max-Age=0"));
  return { location, sessionCookie };
}

const profileFor = (email: string, verified = true): GoogleProfile => ({
  sub: `google-${email}`,
  email,
  email_verified: verified,
  name: "Jan Google",
});

async function verifiedLocal(email: string) {
  await signUp(email, password);
  await openLink(sent.verify.find((mail) => mail.to === email)!.url);
  return db.user.findUniqueOrThrow({ where: { email } });
}

beforeAll(() => removeUsers(`@${domain}`));
afterAll(() => removeUsers(`@${domain}`));

beforeEach(async () => {
  vi.restoreAllMocks();
  sent = captureAuthEmails();
  vi.spyOn(passwordCheck, "checkPasswordLeak").mockResolvedValue("ok");
  await db.rateLimit.deleteMany({ where: { key: { startsWith: "auth:" } } });
});

afterEach(() => vi.unstubAllGlobals());

const nextEmail = () => `google.${++counter}.${Date.now()}@${domain}`;

describe("Google sign-in", () => {
  it("creates a customer with the terms consent", async () => {
    const email = nextEmail();
    const result = await googleSignIn(profileFor(email));

    expect(result.sessionCookie).toBe(true);
    expect(result.location).toContain("/konto");
    const user = await db.user.findUniqueOrThrow({ where: { email } });
    expect(user.role).toBe(Role.CUSTOMER);
    const consents = await db.consent.findMany({ where: { userId: user.id } });
    expect(consents).toHaveLength(2);
    expect(consents.every((consent) => consent.source === "sign-up-google")).toBe(true);
  });

  it("never signs an admin in through Google, nor links Google to the admin", async () => {
    const email = nextEmail();
    const user = await verifiedLocal(email);
    await grantAdminRole(user.id);

    const result = await googleSignIn(profileFor(email));

    expect(result.sessionCookie).toBe(false);
    await expect(db.session.count({ where: { userId: user.id } })).resolves.toBe(0);
    await expect(
      db.account.count({ where: { userId: user.id, providerId: "google" } }),
    ).resolves.toBe(0);
  });

  it("refuses the session of an admin whose Google link predates the role", async () => {
    const email = nextEmail();
    const user = await verifiedLocal(email);
    // Linked as a customer...
    const linked = await googleSignIn(profileFor(email));
    expect(linked.sessionCookie).toBe(true);
    // ...then promoted without grantAdminRole, the case the session hook alone must stop.
    await db.user.update({ where: { id: user.id }, data: { role: Role.ADMIN } });
    await db.session.deleteMany({ where: { userId: user.id } });

    const result = await googleSignIn(profileFor(email));

    expect(result.sessionCookie).toBe(false);
    await expect(db.session.count({ where: { userId: user.id } })).resolves.toBe(0);
  });

  it("does not link Google to an account whose e-mail is not confirmed", async () => {
    const email = nextEmail();
    await signUp(email, password);

    const result = await googleSignIn(profileFor(email));

    expect(result.sessionCookie).toBe(false);
    expect(result.location).toContain("account_not_linked");
    const user = await db.user.findUniqueOrThrow({ where: { email } });
    await expect(
      db.account.count({ where: { userId: user.id, providerId: "google" } }),
    ).resolves.toBe(0);
  });

  it("links Google to a confirmed account with the same verified e-mail", async () => {
    const email = nextEmail();
    const user = await verifiedLocal(email);

    const result = await googleSignIn(profileFor(email));

    expect(result.sessionCookie).toBe(true);
    await expect(
      db.account.count({ where: { userId: user.id, providerId: "google" } }),
    ).resolves.toBe(1);
  });

  it("does not link when Google itself has not verified the e-mail", async () => {
    const email = nextEmail();
    const user = await verifiedLocal(email);

    const result = await googleSignIn(profileFor(email, false));

    expect(result.sessionCookie).toBe(false);
    await expect(
      db.account.count({ where: { userId: user.id, providerId: "google" } }),
    ).resolves.toBe(0);
  });
});

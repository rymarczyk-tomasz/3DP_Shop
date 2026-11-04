import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as callbackGet } from "@/app/api/integrations/furgonetka/callback/route";
import { refreshIntegrationTokens } from "@/lib/cron/integration-tokens";
import { db } from "@/lib/db";
import { createFurgonetkaAuth } from "@/lib/integrations/furgonetka/auth";
import { requireFurgonetkaConfig } from "@/lib/integrations/furgonetka/config";
import { createOAuthState } from "@/lib/integrations/oauth-state";
import { createDbTokenStore, type OAuthTokens } from "@/lib/integrations/token-store";

const provider = "furgonetka";
const day = 24 * 60 * 60 * 1000;
const now = new Date();

const tokens = (suffix: string, accessExpiresInMs: number): OAuthTokens => ({
  accessToken: `access-${suffix}`,
  refreshToken: `refresh-${suffix}`,
  accessExpiresAt: new Date(now.getTime() + accessExpiresInMs),
  refreshExpiresAt: new Date(now.getTime() + 60 * day),
});

function tokenResponse(suffix: string) {
  return Response.json({
    token_type: "Bearer",
    expires_in: 30 * 24 * 60 * 60,
    access_token: `access-${suffix}`,
    refresh_token: `refresh-${suffix}`,
  });
}

const callbackUrl = (params: Record<string, string>) =>
  new Request(
    `http://localhost:3000/api/integrations/furgonetka/callback?${new URLSearchParams(params)}`,
    { headers: { "x-forwarded-for": `198.51.100.${Math.floor(Math.random() * 250)}` } },
  );

beforeAll(() => {
  process.env.FURGONETKA_CLIENT_ID = "integration-client-id";
  process.env.FURGONETKA_CLIENT_SECRET = "integration-client-secret";
});

beforeEach(async () => {
  await db.integrationToken.deleteMany({ where: { provider } });
  await db.rateLimit.deleteMany({ where: { key: { startsWith: "alert:integration-reauth:" } } });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

afterAll(async () => {
  await db.integrationToken.deleteMany({ where: { provider } });
  await db.rateLimit.deleteMany({ where: { key: { startsWith: "oauth-callback:" } } });
});

describe("database token store", () => {
  it("keeps the tokens encrypted and reads them back", async () => {
    const store = createDbTokenStore(provider);
    await store.save(tokens("one", 20 * day));

    const row = await db.integrationToken.findUniqueOrThrow({ where: { provider } });
    expect(row.sealed).not.toContain("access-one");
    expect(row.sealed).not.toContain("refresh-one");
    expect(await store.read()).toEqual(tokens("one", 20 * day));
  });

  it("refreshes only once when two processes find the token due at the same time", async () => {
    await createDbTokenStore(provider).save(tokens("old", day));
    const fetchFn = vi.fn<typeof fetch>(async () => {
      await new Promise((resolve) => setTimeout(resolve, 200));
      return tokenResponse("new");
    });
    const config = requireFurgonetkaConfig();
    // Two separate auth objects, like two server processes sharing the database.
    const first = createFurgonetkaAuth({ config, store: createDbTokenStore(provider), fetchFn });
    const second = createFurgonetkaAuth({ config, store: createDbTokenStore(provider), fetchFn });

    const results = await Promise.all([first.ensureFresh(now), second.ensureFresh(now)]);
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(results.map((result) => result.refreshed).sort()).toEqual([false, true]);
    expect((await createDbTokenStore(provider).read())?.refreshToken).toBe("refresh-new");
  });

  it("records the reason of a failed refresh and clears it after a successful one", async () => {
    const store = createDbTokenStore(provider);
    await store.save(tokens("old", day));
    const config = requireFurgonetkaConfig();
    const failing = createFurgonetkaAuth({
      config,
      store,
      fetchFn: async () => Response.json({ error: "invalid_grant" }, { status: 400 }),
    });
    await expect(failing.ensureFresh(now)).rejects.toMatchObject({ reason: "reauth_required" });
    expect((await store.status())?.lastError).toBe("Furgonetka OAuth: reauth_required (HTTP 400)");
    expect((await store.read())?.refreshToken).toBe("refresh-old");

    const working = createFurgonetkaAuth({
      config,
      store,
      fetchFn: async () => tokenResponse("new"),
    });
    await working.ensureFresh(now);
    expect((await store.status())?.lastError).toBeNull();
  });
});

describe("GET /api/integrations/furgonetka/callback", () => {
  it("rejects a missing or forged state without calling Furgonetka", async () => {
    const fetchFn = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", fetchFn);

    expect((await callbackGet(callbackUrl({ code: "abc" }))).status).toBe(400);
    const forged = `${Date.now() + 60_000}.nonce.forged-mac`;
    expect((await callbackGet(callbackUrl({ code: "abc", state: forged }))).status).toBe(400);
    expect(fetchFn).not.toHaveBeenCalled();
    expect(await db.integrationToken.count({ where: { provider } })).toBe(0);
  });

  it("exchanges the code and stores the tokens for a signed state", async () => {
    const fetchFn = vi.fn<typeof fetch>(async () => tokenResponse("connected"));
    vi.stubGlobal("fetch", fetchFn);

    const response = await callbackGet(
      callbackUrl({ code: "abc123", state: createOAuthState(provider) }),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("referrer-policy")).toBe("no-referrer");
    expect(await response.text()).toContain("Sklep jest połączony");
    expect(new URLSearchParams(String(fetchFn.mock.calls[0]![1]?.body)).get("code")).toBe("abc123");
    expect((await createDbTokenStore(provider).read())?.accessToken).toBe("access-connected");
  });

  it("stores nothing when the owner denies access", async () => {
    vi.stubGlobal("fetch", vi.fn<typeof fetch>());
    const response = await callbackGet(
      callbackUrl({ error: "access_denied", state: createOAuthState(provider) }),
    );
    expect(response.status).toBe(400);
    expect(await db.integrationToken.count({ where: { provider } })).toBe(0);
  });
});

describe("refresh-integration-tokens job", () => {
  it("does nothing while no account is connected", async () => {
    const alert = vi.fn(async () => true);
    expect(await refreshIntegrationTokens(now, { alert })).toEqual({
      connected: 0,
      refreshed: 0,
      alerted: 0,
    });
    expect(alert).not.toHaveBeenCalled();
  });

  it("refreshes a due token without alerting", async () => {
    const store = createDbTokenStore(provider);
    await store.save(tokens("old", day));
    const auth = createFurgonetkaAuth({
      config: requireFurgonetkaConfig(),
      store,
      fetchFn: async () => tokenResponse("new"),
    });
    const alert = vi.fn(async () => true);
    expect(await refreshIntegrationTokens(now, { auth, store, alert })).toEqual({
      connected: 1,
      refreshed: 1,
      alerted: 0,
    });
  });

  it("alerts the admin when the refresh token was revoked", async () => {
    const store = createDbTokenStore(provider);
    await store.save(tokens("old", day));
    const auth = createFurgonetkaAuth({
      config: requireFurgonetkaConfig(),
      store,
      fetchFn: async () => Response.json({ error: "invalid_grant" }, { status: 400 }),
    });
    const alert = vi.fn(async () => true);
    expect(await refreshIntegrationTokens(now, { auth, store, alert })).toMatchObject({
      alerted: 1,
    });
  });

  it("waits a day after a network error while the token still works", async () => {
    const store = createDbTokenStore(provider);
    await store.save(tokens("old", day));
    const auth = createFurgonetkaAuth({
      config: requireFurgonetkaConfig(),
      store,
      fetchFn: async () => {
        throw new TypeError("fetch failed");
      },
    });
    const alert = vi.fn(async () => true);
    expect(await refreshIntegrationTokens(now, { auth, store, alert })).toMatchObject({
      alerted: 0,
    });
  });

  it("sends the real alert e-mail at most once a day", async () => {
    const store = createDbTokenStore(provider);
    await store.save(tokens("old", day));
    const auth = createFurgonetkaAuth({
      config: requireFurgonetkaConfig(),
      store,
      fetchFn: async () => Response.json({ error: "invalid_grant" }, { status: 400 }),
    });
    const first = await refreshIntegrationTokens(now, { auth, store });
    const second = await refreshIntegrationTokens(now, { auth, store });
    expect([first.alerted, second.alerted]).toEqual([1, 0]);
  });
});

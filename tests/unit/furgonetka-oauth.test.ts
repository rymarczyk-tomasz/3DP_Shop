import { describe, expect, it, vi } from "vitest";
import { createFurgonetkaAuth, refreshAheadMs } from "@/lib/integrations/furgonetka/auth";
import { type FurgonetkaConfig, readFurgonetkaConfig } from "@/lib/integrations/furgonetka/config";
import {
  buildAuthorizeUrl,
  exchangeAuthorizationCode,
  FurgonetkaAuthError,
  refreshTokenLifetimeMs,
} from "@/lib/integrations/furgonetka/oauth";
import type { OAuthTokens, TokenStore } from "@/lib/integrations/token-store";

const config: FurgonetkaConfig = {
  sandbox: true,
  clientId: "client-id",
  clientSecret: "client-secret",
  apiBaseUrl: "https://api.sandbox.furgonetka.pl",
  redirectUri: "http://localhost:3000/api/integrations/furgonetka/callback",
};

const now = new Date("2026-11-03T12:00:00Z");
const day = 24 * 60 * 60 * 1000;

function tokenResponse(suffix: string, expiresIn = 30 * 24 * 60 * 60) {
  return Response.json({
    token_type: "Bearer",
    expires_in: expiresIn,
    access_token: `access-${suffix}`,
    refresh_token: `refresh-${suffix}`,
  });
}

// In-memory store whose rotate() runs one callback at a time, like the database row lock.
function memoryStore(initial: OAuthTokens | null) {
  let tokens = initial;
  let queue: Promise<unknown> = Promise.resolve();
  const errors: string[] = [];
  const store: TokenStore = {
    read: async () => tokens,
    status: async () =>
      tokens && {
        accessExpiresAt: tokens.accessExpiresAt,
        refreshExpiresAt: tokens.refreshExpiresAt,
        lastError: errors.at(-1) ?? null,
      },
    save: async (next) => {
      tokens = next;
    },
    rotate: (rotate) => {
      const run = queue.then(async () => {
        if (!tokens) return null;
        tokens = await rotate(tokens);
        return tokens;
      });
      queue = run.catch(() => undefined);
      return run;
    },
    recordError: async (reason) => {
      errors.push(reason);
    },
  };
  return { store, errors, current: () => tokens };
}

const stored = (accessExpiresInMs: number): OAuthTokens => ({
  accessToken: "access-old",
  refreshToken: "refresh-old",
  accessExpiresAt: new Date(now.getTime() + accessExpiresInMs),
  refreshExpiresAt: new Date(now.getTime() + 60 * day),
});

describe("readFurgonetkaConfig", () => {
  it("defaults to the sandbox and builds the redirect URI from the site URL", () => {
    const result = readFurgonetkaConfig({
      FURGONETKA_CLIENT_ID: "id",
      FURGONETKA_CLIENT_SECRET: "secret",
      NEXT_PUBLIC_SITE_URL: "https://staging.example.pl/",
    });
    expect(result).toMatchObject({
      sandbox: true,
      apiBaseUrl: "https://api.sandbox.furgonetka.pl",
      redirectUri: "https://staging.example.pl/api/integrations/furgonetka/callback",
    });
  });

  it("uses production only for FURGONETKA_SANDBOX=false and needs both keys", () => {
    const env = { FURGONETKA_CLIENT_ID: "id", FURGONETKA_CLIENT_SECRET: "secret" };
    expect(readFurgonetkaConfig({ ...env, FURGONETKA_SANDBOX: "false" })?.apiBaseUrl).toBe(
      "https://api.furgonetka.pl",
    );
    expect(readFurgonetkaConfig({ FURGONETKA_CLIENT_ID: "id" })).toBeNull();
  });
});

describe("Furgonetka OAuth", () => {
  it("builds the authorize URL with the registered redirect URI and the state", () => {
    const url = new URL(buildAuthorizeUrl(config, "state-value"));
    expect(url.origin + url.pathname).toBe("https://api.sandbox.furgonetka.pl/oauth/authorize");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      response_type: "code",
      client_id: "client-id",
      redirect_uri: config.redirectUri,
      state: "state-value",
    });
  });

  it("exchanges the code with Basic auth and a form body", async () => {
    const fetchFn = vi.fn<typeof fetch>(async () => tokenResponse("new"));
    const tokens = await exchangeAuthorizationCode(config, "abc123", { fetchFn, now });

    const [url, init] = fetchFn.mock.calls[0]!;
    expect(String(url)).toBe("https://api.sandbox.furgonetka.pl/oauth/token");
    const headers = new Headers(init?.headers);
    expect(headers.get("authorization")).toBe(
      `Basic ${Buffer.from("client-id:client-secret").toString("base64")}`,
    );
    expect(headers.get("content-type")).toBe("application/x-www-form-urlencoded");
    expect(Object.fromEntries(new URLSearchParams(String(init?.body)))).toEqual({
      grant_type: "authorization_code",
      code: "abc123",
      redirect_uri: config.redirectUri,
    });
    expect(tokens).toEqual({
      accessToken: "access-new",
      refreshToken: "refresh-new",
      accessExpiresAt: new Date(now.getTime() + 30 * day),
      refreshExpiresAt: new Date(now.getTime() + refreshTokenLifetimeMs),
    });
  });

  it.each([
    [400, { error: "invalid_grant", error_description: "x" }, "reauth_required"],
    [401, { error: "invalid_client" }, "invalid_client"],
    [500, { message: "oops" }, "provider_error"],
    [200, { token_type: "Bearer" }, "provider_error"],
  ] as const)("maps HTTP %i to %s", async (status, body, reason) => {
    const fetchFn = async () => Response.json(body, { status });
    await expect(exchangeAuthorizationCode(config, "code", { fetchFn, now })).rejects.toMatchObject(
      { reason },
    );
  });

  it("never puts a token or a response body in the error message", async () => {
    const fetchFn = async () =>
      Response.json({ error: "invalid_grant", hint: "refresh-secret" }, { status: 400 });
    const error = await exchangeAuthorizationCode(config, "code-secret", { fetchFn, now }).catch(
      (caught: unknown) => caught,
    );
    expect(error).toBeInstanceOf(FurgonetkaAuthError);
    expect((error as Error).message).not.toMatch(/secret/);
  });
});

describe("createFurgonetkaAuth", () => {
  it("returns the stored token without refreshing while it is far from expiry", async () => {
    const { store } = memoryStore(stored(20 * day));
    const fetchFn = vi.fn<typeof fetch>();
    const auth = createFurgonetkaAuth({ config, store, fetchFn });
    expect(await auth.getAccessToken(now)).toBe("access-old");
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it("refreshes once for parallel requests when the token is due, and saves the new pair", async () => {
    const memory = memoryStore(stored(refreshAheadMs - day));
    const fetchFn = vi.fn<typeof fetch>(async () => tokenResponse("new"));
    const auth = createFurgonetkaAuth({ config, store: memory.store, fetchFn });

    const tokens = await Promise.all([auth.getAccessToken(now), auth.getAccessToken(now)]);
    expect(tokens).toEqual(["access-new", "access-new"]);
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(new URLSearchParams(String(fetchFn.mock.calls[0]![1]?.body)).get("refresh_token")).toBe(
      "refresh-old",
    );
    expect(memory.current()?.refreshToken).toBe("refresh-new");
  });

  it("keeps using a still valid token when the refresh fails, and records the error", async () => {
    const memory = memoryStore(stored(day));
    const fetchFn = async () => Response.json({ error: "invalid_grant" }, { status: 400 });
    const auth = createFurgonetkaAuth({ config, store: memory.store, fetchFn });

    expect(await auth.getAccessToken(now)).toBe("access-old");
    expect(memory.errors).toEqual(["Furgonetka OAuth: reauth_required (HTTP 400)"]);
  });

  it("throws when the token has expired and the refresh fails", async () => {
    const { store } = memoryStore(stored(-day));
    const fetchFn = async () => Response.json({ error: "invalid_grant" }, { status: 400 });
    const auth = createFurgonetkaAuth({ config, store, fetchFn });
    await expect(auth.getAccessToken(now)).rejects.toMatchObject({ reason: "reauth_required" });
  });

  it("throws not_connected without stored tokens", async () => {
    const auth = createFurgonetkaAuth({ config, store: memoryStore(null).store, fetchFn: fetch });
    await expect(auth.getAccessToken(now)).rejects.toMatchObject({ reason: "not_connected" });
  });

  it("after a 401 uses a token rotated by someone else instead of refreshing again", async () => {
    const memory = memoryStore(stored(20 * day));
    const fetchFn = vi.fn<typeof fetch>(async () => tokenResponse("new"));
    const auth = createFurgonetkaAuth({ config, store: memory.store, fetchFn });

    expect(await auth.recoverFromUnauthorized("access-older", now)).toBe("access-old");
    expect(fetchFn).not.toHaveBeenCalled();
    expect(await auth.recoverFromUnauthorized("access-old", now)).toBe("access-new");
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it("ensureFresh reports whether it refreshed", async () => {
    const fetchFn = async () => tokenResponse("new");
    const fresh = createFurgonetkaAuth({
      config,
      store: memoryStore(stored(20 * day)).store,
      fetchFn,
    });
    const due = createFurgonetkaAuth({ config, store: memoryStore(stored(day)).store, fetchFn });
    expect(await fresh.ensureFresh(now)).toEqual({ refreshed: false });
    expect(await due.ensureFresh(now)).toEqual({ refreshed: true });
  });
});

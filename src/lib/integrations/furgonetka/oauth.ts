import { z } from "zod";
import type { FurgonetkaConfig } from "@/lib/integrations/furgonetka/config";
import type { OAuthTokens } from "@/lib/integrations/token-store";

// docs/FURGONETKA.md: authorization_code and refresh_token grants. Access tokens live 30 days,
// refresh tokens are single-use and extend the authorization by up to 3 months.

export const refreshTokenLifetimeMs = 90 * 24 * 60 * 60 * 1000;

export type FetchLike = typeof fetch;

export type FurgonetkaAuthErrorReason =
  // The refresh token was spent or revoked: the owner has to approve access again.
  | "reauth_required"
  // Wrong FURGONETKA_CLIENT_ID or FURGONETKA_CLIENT_SECRET.
  | "invalid_client"
  | "not_connected"
  | "provider_error";

// The message names the reason and the HTTP status only, never a token or a response body.
export class FurgonetkaAuthError extends Error {
  constructor(
    readonly reason: FurgonetkaAuthErrorReason,
    readonly status?: number,
  ) {
    super(`Furgonetka OAuth: ${reason}${status ? ` (HTTP ${status})` : ""}`);
    this.name = "FurgonetkaAuthError";
  }
}

const tokenResponseSchema = z.object({
  token_type: z.string(),
  expires_in: z.number().int().positive(),
  access_token: z.string().min(1),
  refresh_token: z.string().min(1),
});

const tokenErrorSchema = z.object({ error: z.string() });

export function buildAuthorizeUrl(config: FurgonetkaConfig, state: string): string {
  const url = new URL("/oauth/authorize", config.apiBaseUrl);
  url.search = new URLSearchParams({
    response_type: "code",
    client_id: config.clientId,
    redirect_uri: config.redirectUri,
    state,
  }).toString();
  return url.toString();
}

async function requestTokens(
  config: FurgonetkaConfig,
  body: Record<string, string>,
  fetchFn: FetchLike,
  now: Date,
): Promise<OAuthTokens> {
  const basic = Buffer.from(`${config.clientId}:${config.clientSecret}`).toString("base64");
  let response: Response;
  try {
    response = await fetchFn(new URL("/oauth/token", config.apiBaseUrl), {
      method: "POST",
      headers: {
        authorization: `Basic ${basic}`,
        "content-type": "application/x-www-form-urlencoded",
        accept: "application/json",
      },
      body: new URLSearchParams(body).toString(),
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new FurgonetkaAuthError("provider_error");
  }

  const json: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const error = tokenErrorSchema.safeParse(json);
    const code = error.success ? error.data.error : null;
    if (code === "invalid_grant") throw new FurgonetkaAuthError("reauth_required", response.status);
    if (code === "invalid_client") throw new FurgonetkaAuthError("invalid_client", response.status);
    throw new FurgonetkaAuthError("provider_error", response.status);
  }

  const parsed = tokenResponseSchema.safeParse(json);
  if (!parsed.success) {
    throw new FurgonetkaAuthError("provider_error", response.status);
  }
  return {
    accessToken: parsed.data.access_token,
    refreshToken: parsed.data.refresh_token,
    accessExpiresAt: new Date(now.getTime() + parsed.data.expires_in * 1000),
    refreshExpiresAt: new Date(now.getTime() + refreshTokenLifetimeMs),
  };
}

// The code lives 30 seconds, so the callback exchanges it straight away.
export function exchangeAuthorizationCode(
  config: FurgonetkaConfig,
  code: string,
  { fetchFn = fetch, now = new Date() }: { fetchFn?: FetchLike; now?: Date } = {},
): Promise<OAuthTokens> {
  return requestTokens(
    config,
    { grant_type: "authorization_code", code, redirect_uri: config.redirectUri },
    fetchFn,
    now,
  );
}

export function refreshTokens(
  config: FurgonetkaConfig,
  refreshToken: string,
  { fetchFn = fetch, now = new Date() }: { fetchFn?: FetchLike; now?: Date } = {},
): Promise<OAuthTokens> {
  return requestTokens(
    config,
    { grant_type: "refresh_token", refresh_token: refreshToken },
    fetchFn,
    now,
  );
}

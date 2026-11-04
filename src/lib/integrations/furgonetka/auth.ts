import type { FurgonetkaConfig } from "@/lib/integrations/furgonetka/config";
import {
  type FetchLike,
  FurgonetkaAuthError,
  refreshTokens,
} from "@/lib/integrations/furgonetka/oauth";
import type { OAuthTokens, TokenStore } from "@/lib/integrations/token-store";

const day = 24 * 60 * 60 * 1000;

// Refresh this long before the access token expires. The daily cron job normally does it, so
// a request almost never waits for a refresh.
export const refreshAheadMs = 7 * day;

export type FurgonetkaAuth = {
  getAccessToken(now?: Date): Promise<string>;
  // After a 401 for `rejected`: another process may have rotated the tokens since, so the
  // stored token is tried first and a refresh happens only if it is still the rejected one.
  recoverFromUnauthorized(rejected: string, now?: Date): Promise<string>;
  // For the cron job. Refreshes when the access token is due.
  ensureFresh(now?: Date): Promise<{ refreshed: boolean }>;
};

export function createFurgonetkaAuth({
  config,
  store,
  fetchFn = fetch,
}: {
  config: FurgonetkaConfig;
  store: TokenStore;
  fetchFn?: FetchLike;
}): FurgonetkaAuth {
  const isDue = (tokens: OAuthTokens, now: Date) =>
    tokens.accessExpiresAt.getTime() - now.getTime() <= refreshAheadMs;

  async function refresh(
    now: Date,
    needsRefresh: (current: OAuthTokens) => boolean,
  ): Promise<{ tokens: OAuthTokens; refreshed: boolean }> {
    let refreshed = false;
    let tokens: OAuthTokens | null;
    try {
      tokens = await store.rotate(async (current) => {
        if (!needsRefresh(current)) {
          return current;
        }
        refreshed = true;
        return refreshTokens(config, current.refreshToken, { fetchFn, now });
      });
    } catch (error) {
      if (error instanceof FurgonetkaAuthError) {
        await store.recordError(error.message);
      }
      throw error;
    }
    if (!tokens) {
      throw new FurgonetkaAuthError("not_connected");
    }
    return { tokens, refreshed };
  }

  async function readConnected(): Promise<OAuthTokens> {
    const tokens = await store.read();
    if (!tokens) {
      throw new FurgonetkaAuthError("not_connected");
    }
    return tokens;
  }

  return {
    async getAccessToken(now = new Date()) {
      const tokens = await readConnected();
      if (!isDue(tokens, now)) {
        return tokens.accessToken;
      }
      try {
        return (await refresh(now, (current) => isDue(current, now))).tokens.accessToken;
      } catch (error) {
        // A failed refresh is recorded for the alert, but a token that still works is used.
        if (tokens.accessExpiresAt > now && error instanceof FurgonetkaAuthError) {
          return tokens.accessToken;
        }
        throw error;
      }
    },

    async recoverFromUnauthorized(rejected, now = new Date()) {
      const tokens = await readConnected();
      if (tokens.accessToken !== rejected) {
        return tokens.accessToken;
      }
      const result = await refresh(now, (current) => current.accessToken === rejected);
      return result.tokens.accessToken;
    },

    async ensureFresh(now = new Date()) {
      await readConnected();
      const { refreshed } = await refresh(now, (current) => isDue(current, now));
      return { refreshed };
    },
  };
}

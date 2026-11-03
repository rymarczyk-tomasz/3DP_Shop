import { z } from "zod";
import { decryptSecret, encryptSecret } from "@/lib/crypto";
import { db } from "@/lib/db";

export type OAuthTokens = {
  accessToken: string;
  refreshToken: string;
  accessExpiresAt: Date;
  refreshExpiresAt: Date;
};

export type TokenStatus = {
  accessExpiresAt: Date;
  refreshExpiresAt: Date;
  lastError: string | null;
};

// What an integration module needs from storage. The module itself never touches the database:
// the registry hands it this store.
export interface TokenStore {
  read(): Promise<OAuthTokens | null>;
  status(): Promise<TokenStatus | null>;
  save(tokens: OAuthTokens): Promise<void>;
  // Runs `rotate` while holding a lock on the stored tokens and saves what it returns before the
  // lock is released. Refresh tokens are single-use, so two refreshes at once must never happen.
  rotate(rotate: (current: OAuthTokens) => Promise<OAuthTokens>): Promise<OAuthTokens | null>;
  recordError(reason: string): Promise<void>;
}

const sealedTokensSchema = z.object({ accessToken: z.string(), refreshToken: z.string() });

type Row = { sealed: string; accessExpiresAt: Date; refreshExpiresAt: Date };

function unseal(row: Row): OAuthTokens | null {
  const plain = decryptSecret(row.sealed);
  const parsed = plain ? sealedTokensSchema.safeParse(JSON.parse(plain)) : null;
  if (!parsed?.success) {
    return null;
  }
  return {
    ...parsed.data,
    accessExpiresAt: row.accessExpiresAt,
    refreshExpiresAt: row.refreshExpiresAt,
  };
}

function seal(tokens: OAuthTokens) {
  return {
    sealed: encryptSecret(
      JSON.stringify({ accessToken: tokens.accessToken, refreshToken: tokens.refreshToken }),
    ),
    accessExpiresAt: tokens.accessExpiresAt,
    refreshExpiresAt: tokens.refreshExpiresAt,
    lastError: null,
  };
}

// The refresh call happens inside the transaction, so allow for a slow provider.
const rotateTimeoutMs = 30_000;

export function createDbTokenStore(provider: string): TokenStore {
  return {
    async read() {
      const row = await db.integrationToken.findUnique({ where: { provider } });
      return row ? unseal(row) : null;
    },

    async status() {
      return db.integrationToken.findUnique({
        where: { provider },
        select: { accessExpiresAt: true, refreshExpiresAt: true, lastError: true },
      });
    },

    async save(tokens) {
      const data = seal(tokens);
      await db.integrationToken.upsert({
        where: { provider },
        create: { provider, ...data },
        update: data,
      });
    },

    async rotate(rotate) {
      return db.$transaction(
        async (tx) => {
          const [row] = await tx.$queryRaw<Row[]>`
            SELECT "sealed", "accessExpiresAt", "refreshExpiresAt" FROM "IntegrationToken"
            WHERE "provider" = ${provider} FOR UPDATE`;
          const current = row ? unseal(row) : null;
          if (!current) {
            return null;
          }
          const next = await rotate(current);
          if (next !== current) {
            await tx.integrationToken.update({ where: { provider }, data: seal(next) });
          }
          return next;
        },
        { timeout: rotateTimeoutMs, maxWait: rotateTimeoutMs },
      );
    },

    async recordError(reason) {
      await db.integrationToken.updateMany({ where: { provider }, data: { lastError: reason } });
    },
  };
}

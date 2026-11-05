// The e2e suite runs against its own database, never the development one. Its address is
// E2E_DATABASE_URL, or DATABASE_URL with "_e2e" appended to the database name
// (shop_3dp → shop_3dp_e2e). scripts/e2e-database.mts empties and seeds it before every run.

const suffix = "_e2e";
const localHosts = new Set(["localhost", "127.0.0.1", "[::1]"]);

type Env = Record<string, string | undefined>;

export function e2eDatabaseUrl(env: Env = process.env): string {
  const explicit = env.E2E_DATABASE_URL?.trim();
  const base = explicit || env.DATABASE_URL?.trim();
  if (!base) {
    throw new Error("Set E2E_DATABASE_URL or DATABASE_URL for the e2e database");
  }
  const url = new URL(base);
  const name = decodeURIComponent(url.pathname.slice(1));
  if (!explicit && !name.endsWith(suffix)) {
    url.pathname = `/${encodeURIComponent(name + suffix)}`;
  }
  return url.toString();
}

// The suite empties this database, so it must be a local one meant for it.
export function assertSafeE2eDatabase(databaseUrl: string): void {
  const url = new URL(databaseUrl);
  if (!decodeURIComponent(url.pathname.slice(1)).endsWith(suffix)) {
    throw new Error(`Refusing to touch the database: its name must end with ${suffix}`);
  }
  if (!localHosts.has(url.hostname)) {
    throw new Error("Refusing to touch the database: the e2e database must be on localhost");
  }
}

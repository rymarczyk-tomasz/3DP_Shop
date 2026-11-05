// Prepares the e2e database before every run, without dropping it: creates it when missing,
// applies the missing migrations (`prisma migrate deploy`, which never deletes data), empties
// every application table and seeds it again. Playwright runs it before building the app,
// because the build prerenders the catalogue from this database. Playwright starts its web
// server before globalSetup, so this cannot live in tests/e2e/global-setup.ts.
//
//   npx tsx scripts/e2e-database.mts
//
// A migration that cannot apply to the existing e2e database needs a reset, which is a manual
// decision: ask the owner (README, "Osobna baza e2e").

import "dotenv/config";
import { spawnSync } from "node:child_process";
import { rm } from "node:fs/promises";
import pg from "pg";
import { assertSafeE2eDatabase, e2eDatabaseUrl } from "../tests/e2e/database-url";

function databaseName(databaseUrl: string): string {
  return decodeURIComponent(new URL(databaseUrl).pathname.slice(1));
}

async function withClient<T>(connectionString: string, work: (client: pg.Client) => Promise<T>) {
  const client = new pg.Client({ connectionString });
  await client.connect();
  try {
    return await work(client);
  } finally {
    await client.end();
  }
}

async function createIfMissing(databaseUrl: string) {
  const name = databaseName(databaseUrl);
  const server = new URL(databaseUrl);
  server.pathname = "/postgres";
  await withClient(server.toString(), async (client) => {
    const { rowCount } = await client.query("SELECT 1 FROM pg_database WHERE datname = $1", [name]);
    if (rowCount === 0) {
      // Identifiers cannot be parameters; the name was checked and is quoted.
      await client.query(`CREATE DATABASE "${name.replaceAll('"', '""')}"`);
      console.log(`Created the e2e database ${name}`);
    }
  });
}

// Every table of the application, Prisma's migration history excepted.
async function truncateApplicationTables(databaseUrl: string) {
  await withClient(databaseUrl, async (client) => {
    const { rows } = await client.query<{ tablename: string }>(
      `SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`,
    );
    if (rows.length === 0) return;
    const tables = rows.map(({ tablename }) => `"public"."${tablename.replaceAll('"', '""')}"`);
    await client.query(`TRUNCATE TABLE ${tables.join(", ")} RESTART IDENTITY CASCADE`);
  });
}

function npx(args: string[], databaseUrl: string) {
  const result = spawnSync("npx", args, {
    stdio: "inherit",
    shell: process.platform === "win32",
    env: { ...process.env, DATABASE_URL: databaseUrl },
  });
  if (result.status !== 0) {
    throw new Error(`npx ${args.join(" ")} failed`);
  }
}

const databaseUrl = e2eDatabaseUrl();
assertSafeE2eDatabase(databaseUrl);
await createIfMissing(databaseUrl);
npx(["prisma", "migrate", "deploy"], databaseUrl);
await truncateApplicationTables(databaseUrl);
npx(["prisma", "db", "seed"], databaseUrl);
// The seed gives products new ids, while Next.js keeps cached catalogue data across builds
// (.next/cache/fetch-cache, up to 5 minutes). Stale ids would make "Dodaj do koszyka" fail, so the
// data cache goes; the compiler cache (.next/cache/turbopack) stays.
await rm(".next/cache/fetch-cache", { recursive: true, force: true });
console.log(`The e2e database ${databaseName(databaseUrl)} is ready`);

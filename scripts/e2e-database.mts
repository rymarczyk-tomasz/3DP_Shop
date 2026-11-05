// Rebuilds the e2e database from scratch, the same way CI starts: creates it when missing, then
// every migration and the seed. Playwright runs it before building the app, because the build
// prerenders the catalogue from this database. It never touches DATABASE_URL itself.
//
//   npx tsx scripts/e2e-database.mts

import "dotenv/config";
import { spawnSync } from "node:child_process";
import pg from "pg";
import { e2eDatabaseUrl } from "../tests/e2e/database-url";

async function createIfMissing(databaseUrl: string) {
  const name = decodeURIComponent(new URL(databaseUrl).pathname.slice(1));
  const server = new URL(databaseUrl);
  server.pathname = "/postgres";
  const client = new pg.Client({ connectionString: server.toString() });
  await client.connect();
  try {
    const { rowCount } = await client.query("SELECT 1 FROM pg_database WHERE datname = $1", [name]);
    if (rowCount === 0) {
      // Identifiers cannot be parameters; e2eDatabaseUrl() checked the name, and it is quoted.
      await client.query(`CREATE DATABASE "${name.replaceAll('"', '""')}"`);
      console.log(`Created the e2e database ${name}`);
    }
  } finally {
    await client.end();
  }
}

function run(args: string[], databaseUrl: string) {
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
await createIfMissing(databaseUrl);
run(["prisma", "migrate", "reset", "--force"], databaseUrl);
run(["prisma", "db", "seed"], databaseUrl);

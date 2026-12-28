import { getAuthTables } from "better-auth/db";
import { afterAll, describe, expect, it } from "vitest";
import { auth } from "@/lib/auth";
import { currentLegalVersions } from "@/lib/legal/store";
import { db } from "@/lib/db";
import { requestHeaders } from "./helpers/auth";

const email = `integration-${Date.now()}@example.com`;
const attackerEmail = `attacker-${Date.now()}@example.com`;
const password = "integration-test-password";

async function columnsByTable(): Promise<Map<string, Set<string>>> {
  const rows = await db.$queryRaw<{ table_name: string; column_name: string }[]>`
    SELECT table_name, column_name FROM information_schema.columns WHERE table_schema = 'public'`;

  const columns = new Map<string, Set<string>>();
  for (const { table_name, column_name } of rows) {
    columns.set(table_name, (columns.get(table_name) ?? new Set()).add(column_name));
  }
  return columns;
}

afterAll(async () => {
  await db.user.deleteMany({ where: { email: { in: [email, attackerEmail] } } });
  await db.$disconnect();
});

// Registration, sign-in and two-factor flows are in tests/integration/auth-*.test.ts.
describe("Better Auth on the migrated database", () => {
  it("initialises from auth.ts", async () => {
    const context = await auth.$context;

    expect(context.tables.user).toBeDefined();
    expect(context.tables.twoFactor).toBeDefined();
  });

  it("finds every column the installed library expects, including 2FA", async () => {
    const columns = await columnsByTable();
    const tables = getAuthTables(auth.options);

    expect(Object.keys(tables)).toEqual(expect.arrayContaining(["user", "twoFactor"]));
    for (const table of Object.values(tables)) {
      const tableColumns = columns.get(table.modelName);

      expect(tableColumns, `table ${table.modelName}`).toBeDefined();
      for (const [key, field] of Object.entries(table.fields)) {
        const column = field.fieldName ?? key;
        expect(tableColumns?.has(column), `${table.modelName}.${column}`).toBe(true);
      }
    }
  });

  it("does not let a sign-up choose the role", async () => {
    // A complete sign-up (terms accepted), so only the role field could make it fail.
    const body = {
      name: "Attacker",
      email: attackerEmail,
      password,
      acceptTerms: true,
      legalVersions: await currentLegalVersions(),
      role: "ADMIN",
    };

    await auth.api
      .signUpEmail({ body: body as never, headers: requestHeaders() })
      .catch(() => undefined);

    expect(await db.user.count({ where: { email: attackerEmail } })).toBe(1);

    expect(await db.user.count({ where: { email: attackerEmail, role: "ADMIN" } })).toBe(0);
  });
});

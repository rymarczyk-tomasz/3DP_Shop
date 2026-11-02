import { getAuthTables } from "better-auth/db";
import { afterAll, describe, expect, it } from "vitest";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

const email = `integration-${Date.now()}@example.com`;
const attackerEmail = `attacker-${Date.now()}@example.com`;
const password = "integration-test-password";

function cookieHeaders(response: Headers): Headers {
  const cookie = response
    .getSetCookie()
    .map((value) => value.split(";")[0])
    .join("; ");
  return new Headers({ cookie });
}

async function signUpAndKeepCookies() {
  const { headers } = await auth.api.signUpEmail({
    body: { name: "Integration Test", email, password },
    returnHeaders: true,
  });
  return cookieHeaders(headers);
}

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

  it("registers a customer, signs in and reads the session", async () => {
    const headers = await signUpAndKeepCookies();

    const session = await auth.api.getSession({ headers });
    expect(session?.user.email).toBe(email);

    const user = await db.user.findUniqueOrThrow({ where: { email } });
    expect(user.role).toBe("CUSTOMER");
    expect(user.marketingConsent).toBe(false);

    const account = await db.account.findFirstOrThrow({ where: { userId: user.id } });
    expect(account.providerId).toBe("credential");
    expect(account.password).not.toContain(password);

    const signIn = await auth.api.signInEmail({ body: { email, password } });
    expect(signIn.user.email).toBe(email);
  });

  it("does not let a sign-up choose the role", async () => {
    const body = { name: "Attacker", email: attackerEmail, password, role: "ADMIN" };

    await auth.api.signUpEmail({ body }).catch(() => undefined);

    expect(await db.user.count({ where: { email: attackerEmail, role: "ADMIN" } })).toBe(0);
  });

  it("stores a two-factor secret through the plugin", async () => {
    const { headers: signInResponse } = await auth.api.signInEmail({
      body: { email, password },
      returnHeaders: true,
    });
    const headers = cookieHeaders(signInResponse);

    const result = await auth.api.enableTwoFactor({ body: { password }, headers });
    if (result.method !== "totp") {
      throw new Error(`Expected TOTP setup, received ${result.method}`);
    }
    expect(result.totpURI).toContain("otpauth://");
    expect(result.backupCodes.length).toBeGreaterThan(0);

    const user = await db.user.findUniqueOrThrow({
      where: { email },
      include: { twofactors: true },
    });
    expect(user.twofactors).toHaveLength(1);
    expect(user.twofactors[0]?.secret).toBeTruthy();
    expect(user.twofactors[0]?.failedVerificationCount).toBe(0);
  });
});

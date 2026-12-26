import "dotenv/config";
import { createHmac, randomInt, randomUUID } from "node:crypto";
import { expect, type Page } from "@playwright/test";
import { Client } from "pg";
import { newEmail, password, register, signIn, verify } from "./accounts";
import { assertSafeE2eDatabase, e2eDatabaseUrl } from "./database-url";

// Shared by the admin e2e suites. The seeded admin stays without 2FA for tests/e2e/auth.spec.ts,
// so every test here gets its own admin: a fresh account, promoted in the e2e database the way
// the seed promotes ADMIN_EMAIL, then taken through the 2FA setup page.

async function promoteToAdmin(email: string): Promise<void> {
  const databaseUrl = e2eDatabaseUrl();
  assertSafeE2eDatabase(databaseUrl);
  const client = new Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    await client.query(`UPDATE "user" SET "role" = 'ADMIN' WHERE "email" = $1`, [email]);
  } finally {
    await client.end();
  }
}

// The widest rows the dashboard has to fit: a long first name without a break, a large amount and
// the longest status. Dated ahead, so they come first whatever other tests order. Returns a
// function that removes them.
export async function addWideOrders(): Promise<() => Promise<void>> {
  const databaseUrl = e2eDatabaseUrl();
  assertSafeE2eDatabase(databaseUrl);
  const run = async (sql: string, values: unknown[]) => {
    const client = new Client({ connectionString: databaseUrl });
    await client.connect();
    try {
      await client.query(sql, values);
    } finally {
      await client.end();
    }
  };
  const ids = Array.from({ length: 5 }, () => `e2e-wide-${randomUUID()}`);
  // Far above the sequence, so the number never meets one of a real order.
  const firstNumber = randomInt(10_000, 90_000);
  await run(
    `INSERT INTO "Order" ("id", "number", "status", "accessTokenHash", "accessTokenExpiresAt",
       "email", "emailHmac", "phone", "customerName", "shippingCarrier", "shippingName",
       "shippingGross", "shippingVatRate", "itemsGross", "totalGross", "estimatedDispatchDays",
       "paymentMethod", "createdAt")
     SELECT "id", $2::int + "position", 'AWAITING_PAYMENT', "id", now() + interval '1 day',
       'wide@example.com', 'e2e', '600100200', 'Konstantynopolitańczykiewiczowski Jan',
       'INPOST_LOCKER', 'InPost Paczkomat', 0, 23, 1234567, 1234567, 2, 'BANK_TRANSFER',
       now() + interval '1 hour'
     FROM unnest($1::text[]) WITH ORDINALITY AS "row" ("id", "position")`,
    [ids, firstNumber],
  );
  return () => run(`DELETE FROM "Order" WHERE "id" = ANY($1::text[])`, [ids]);
}

// RFC 6238 TOTP (SHA-1, 6 digits, 30 s) from the Base32 secret shown on the setup page.
function totp(secret: string, at = Date.now()): string {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const char of secret.replace(/[\s=]/g, "").toUpperCase()) {
    bits += alphabet.indexOf(char).toString(2).padStart(5, "0");
  }
  const bytes = Buffer.from((bits.match(/.{8}/g) ?? []).map((byte) => Number.parseInt(byte, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(at / 1000 / 30)));
  const hmac = createHmac("sha1", bytes).update(counter).digest();
  const offset = hmac[hmac.length - 1]! & 0x0f;
  return String((hmac.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}

// Registers, promotes, signs in and turns 2FA on; ends on the dashboard at /admin.
export async function signedInAdmin(page: Page, tag: string): Promise<string> {
  const email = newEmail(tag);
  await register(page, email);
  await verify(page, email);
  await promoteToAdmin(email);

  await page.goto("/logowanie?next=/admin");
  await signIn(page, email);
  await expect(page).toHaveURL(/\/admin\/zabezpieczenia$/);
  await page.getByLabel("Twoje hasło").fill(password);
  await page.getByRole("button", { name: "Rozpocznij" }).click();
  const secret = await page.getByTestId("totp-secret").innerText();
  await page.getByLabel("Kod z aplikacji").fill(totp(secret));
  await page.getByRole("button", { name: "Włącz weryfikację" }).click();
  await page.getByRole("button", { name: "Zapisałem kody, przejdź do panelu" }).click();
  await expect(page).toHaveURL(/\/admin$/);
  return email;
}

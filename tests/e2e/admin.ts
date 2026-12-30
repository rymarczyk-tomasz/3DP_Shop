import "dotenv/config";
import { createHmac, randomInt, randomUUID } from "node:crypto";
import { expect, type Page } from "@playwright/test";
import { Client } from "pg";
import sharp from "sharp";
import { newEmail, password, register, signIn, verify } from "./accounts";
import { assertSafeE2eDatabase, e2eDatabaseUrl } from "./database-url";
import { storePhoto } from "./uploads";

// Shared by the admin e2e suites. The seeded admin stays without 2FA for tests/e2e/auth.spec.ts,
// so every test here gets its own admin: a fresh account, promoted in the e2e database the way
// the seed promotes ADMIN_EMAIL, then taken through the 2FA setup page.

async function promoteToAdmin(email: string): Promise<void> {
  await runOnE2eDatabase(`UPDATE "user" SET "role" = 'ADMIN' WHERE "email" = $1`, [email]);
}

export async function runOnE2eDatabase(sql: string, values: unknown[]): Promise<void> {
  const databaseUrl = e2eDatabaseUrl();
  assertSafeE2eDatabase(databaseUrl);
  const client = new Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    await client.query(sql, values);
  } finally {
    await client.end();
  }
}

// The settings belong to the whole shop, so tests that change them take turns, also between the
// projects of a parallel run. Afterwards the rows are as they were, even when the test failed, and
// the legal texts it published are gone.
export async function withSettingsToItself(test: () => Promise<void>): Promise<void> {
  const databaseUrl = e2eDatabaseUrl();
  assertSafeE2eDatabase(databaseUrl);
  const client = new Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    await client.query(`SELECT pg_advisory_lock(hashtextextended('e2e-settings', 0))`);
    const settings = await client.query(`SELECT "key", "value" FROM "StoreSetting"`);
    const methods = await client.query(`SELECT * FROM "ShippingMethod"`);
    const texts = await client.query(`SELECT "id" FROM "LegalDocumentVersion"`);
    try {
      await test();
    } finally {
      await client.query("BEGIN");
      await client.query(`DELETE FROM "StoreSetting"`);
      await client.query(
        `INSERT INTO "StoreSetting" SELECT * FROM jsonb_populate_recordset(null::"StoreSetting", $1)`,
        [JSON.stringify(settings.rows)],
      );
      await client.query(`DELETE FROM "ShippingMethod"`);
      await client.query(
        `INSERT INTO "ShippingMethod" SELECT * FROM jsonb_populate_recordset(null::"ShippingMethod", $1)`,
        [JSON.stringify(methods.rows)],
      );
      await client.query(`DELETE FROM "LegalDocumentVersion" WHERE NOT "id" = ANY($1::text[])`, [
        texts.rows.map(({ id }: { id: string }) => id),
      ]);
      await client.query("COMMIT");
    }
  } finally {
    await client.end();
  }
}

// An order of two pieces, delivered and paid through the mock operator, with one request of the
// customer to withdraw from one of them. The statement came 12 days ago, so its deadline is close.
export async function addDeliveredOrder(): Promise<{
  id: string;
  number: number;
  returnNumber: number;
  email: string;
  remove: () => Promise<void>;
}> {
  const order = await addTransferOrder();
  const { id, number } = order;
  const returnNumber = number;
  await runOnE2eDatabase(
    `UPDATE "Order" SET "status" = 'DELIVERED', "paymentMethod" = 'ONLINE', "paidAt" = now(),
       "createdAt" = now() - interval '20 days', "shippingGross" = 1500, "itemsGross" = 11998,
       "totalGross" = 13498
     WHERE "id" = $1`,
    [id],
  );
  await runOnE2eDatabase(
    `UPDATE "OrderItem" SET "quantity" = 2, "lineTotalGross" = 11998 WHERE "orderId" = $1`,
    [id],
  );
  await runOnE2eDatabase(
    `UPDATE "Payment" SET "method" = 'ONLINE', "provider" = 'mock', "externalId" = 'mock_' || $1,
       "status" = 'SUCCEEDED', "amountGross" = 13498
     WHERE "orderId" = $1`,
    [id],
  );
  await runOnE2eDatabase(`DELETE FROM "Notification" WHERE "orderId" = $1`, [id]);
  await runOnE2eDatabase(
    `INSERT INTO "ReturnRequest" ("id", "number", "orderId", "type", "items", "reason",
       "createdAt", "updatedAt")
     VALUES ($1 || '-return', $2, $1, 'WITHDRAWAL', $3, 'Nie pasuje do szafy',
       now() - interval '12 days', now())`,
    [id, returnNumber, JSON.stringify([{ orderItemId: `${id}-item`, quantity: 1 }])],
  );
  return { ...order, returnNumber };
}

// A made-to-order product paid by bank transfer, still waiting for the money, with one e-mail the
// mail server refused. Everything the order actions can do starts here.
export async function addTransferOrder(): Promise<{
  id: string;
  number: number;
  email: string;
  remove: () => Promise<void>;
}> {
  const id = `e2e-actions-${randomUUID()}`;
  // Far above the sequence and the numbers of addWideOrders().
  const number = randomInt(100_000, 900_000);
  const email = `actions.${randomUUID()}@example.com`;
  await runOnE2eDatabase(
    `INSERT INTO "Order" ("id", "number", "status", "accessTokenHash", "accessTokenExpiresAt",
       "email", "emailHmac", "phone", "customerName", "shippingCarrier", "shippingName",
       "pickupPointId", "pickupPoint", "shippingGross", "shippingVatRate", "itemsGross",
       "totalGross", "estimatedDispatchDays", "paymentMethod")
     VALUES ($1, $2, 'AWAITING_PAYMENT', $1, now() + interval '1 day', $3, 'e2e', '600100200',
       'Anna Testowa', 'INPOST_LOCKER', 'InPost Paczkomat', 'MCK01A', $4, 0, 23, 5999, 5999, 7,
       'BANK_TRANSFER')`,
    [
      id,
      number,
      email,
      JSON.stringify({
        id: "MCK01A",
        name: "Paczkomat MCK01A",
        address: { street: "Testowa 1", postalCode: "00-001", city: "Warszawa", country: "PL" },
      }),
    ],
  );
  await runOnE2eDatabase(
    `INSERT INTO "OrderItem" ("id", "orderId", "name", "sku", "unitGross", "regularUnitGross",
       "vatRate", "quantity", "lineTotalGross", "dispatchDays", "availability")
     VALUES ($1 || '-item', $1, 'Uchwyt na zamówienie', 'E2E-ACTIONS', 5999, 5999, 23, 1, 5999, 7,
       'MADE_TO_ORDER')`,
    [id],
  );
  await runOnE2eDatabase(
    `INSERT INTO "Payment" ("id", "orderId", "method", "provider", "amountGross")
     VALUES ($1 || '-payment', $1, 'BANK_TRANSFER', 'manual', 5999)`,
    [id],
  );
  await runOnE2eDatabase(
    `INSERT INTO "Notification" ("id", "dedupeKey", "orderId", "kind", "status", "attempts",
       "updatedAt")
     VALUES ($1 || '-email', 'ORDER_PLACED:order:' || $1, $1, 'ORDER_PLACED', 'FAILED', 6, now())`,
    [id],
  );
  return {
    id,
    number,
    email,
    remove: () => removeOrders(`SELECT $1::text`, id),
  };
}

// `idsSql` selects the ids of the orders from $1.
async function removeOrders(idsSql: string, value: string): Promise<void> {
  for (const table of [
    "Notification",
    "Invoice",
    "Refund",
    "ReturnRequest",
    "OrderEvent",
    "Shipment",
    "Payment",
    "Consent",
    "Review",
    "DiscountRedemption",
    "OrderItem",
  ]) {
    await runOnE2eDatabase(`DELETE FROM "${table}" WHERE "orderId" IN (${idsSql})`, [value]);
  }
  await runOnE2eDatabase(`DELETE FROM "Order" WHERE "id" IN (${idsSql})`, [value]);
}

export const removeOrdersOf = (customerEmail: string) =>
  removeOrders(`SELECT "id" FROM "Order" WHERE "email" = $1`, customerEmail);

// The articles of a test, by a part of their address, with the redirects they left.
export async function removeArticles(code: string): Promise<void> {
  await runOnE2eDatabase(`DELETE FROM "Article" WHERE "slug" LIKE $1`, [`%${code}%`]);
  await runOnE2eDatabase(`DELETE FROM "Redirect" WHERE "fromPath" LIKE $1`, [
    `/poradnik/%${code}%`,
  ]);
}

// The codes and automatic promotions of a test, by a part of their name.
export async function removePromotions(code: string): Promise<void> {
  const names = `%${code}%`;
  await runOnE2eDatabase(`DELETE FROM "DiscountCode" WHERE "code" ILIKE $1`, [names]);
  await runOnE2eDatabase(`DELETE FROM "AutoPromotion" WHERE "name" ILIKE $1`, [names]);
}

// A product of its own for one test, on sale with a price since yesterday. The name is long, the
// way real ones are.
export async function addProduct(): Promise<{
  id: string;
  name: string;
  slug: string;
  sku: string;
  remove: () => Promise<void>;
}> {
  const id = `e2e-product-${randomUUID()}`;
  const code = randomUUID().slice(0, 8);
  const name = `Uchwyt magnetyczny na pistolet i trzy magazynki ${code}`;
  const slug = `uchwyt-testowy-${code}`;
  const sku = `E2E-${code.toUpperCase()}`;
  await runOnE2eDatabase(
    `INSERT INTO "Product" ("id", "slug", "sku", "name", "description", "priceGross", "status",
       "publishedAt", "categoryId", "updatedAt")
     SELECT $1, $2, $3, $4, 'Opis produktu testowego.', 5000, 'ACTIVE', now() - interval '1 day',
       "id", now()
     FROM "Category" WHERE "slug" = 'organizery'`,
    [id, slug, sku, name],
  );
  await runOnE2eDatabase(
    `INSERT INTO "PriceHistory" ("id", "productId", "effectiveGross", "regularGross", "source",
       "validFrom")
     VALUES ($1 || '-price', $1, 5000, 5000, 'BASE', now() - interval '1 day')`,
    [id],
  );
  return { id, name, slug, sku, remove: () => removeProduct(id) };
}

// The seeded products have no photos.
export async function addProductPhotos(productId: string, alts: readonly string[]): Promise<void> {
  const colors = ["#2288ee", "#ee8822", "#22aa66", "#aa2266"];
  for (const [index, alt] of alts.entries()) {
    await runOnE2eDatabase(
      `INSERT INTO "ProductImage" ("id", "productId", "url", "alt", "sortOrder")
       VALUES ($1 || '-photo-' || $4::int, $1, $2, $3, $4::int)`,
      [productId, await storePhoto(colors[index % colors.length]!), alt, index],
    );
  }
}

// With everything a form may have added to it.
async function removeProduct(id: string): Promise<void> {
  await runOnE2eDatabase(
    `DELETE FROM "Redirect" WHERE "toPath" IN
       (SELECT '/produkt/' || "slug" FROM "Product" WHERE "id" = $1)`,
    [id],
  );
  await runOnE2eDatabase(`DELETE FROM "PriceHistory" WHERE "productId" = $1`, [id]);
  await runOnE2eDatabase(`DELETE FROM "FaqItem" WHERE "productId" = $1`, [id]);
  await runOnE2eDatabase(`DELETE FROM "Product" WHERE "id" = $1`, [id]);
}

// For a product a test added in the panel. The id is in the address of its form.
export async function removeProductOf(page: Page): Promise<void> {
  const [, id] = /\/admin\/produkty\/([^/?]+)/.exec(page.url()) ?? [];
  if (id && id !== "nowy") await removeProduct(id);
}

export const wideItemName = "Magnetyczny organizer Konstantynopolitańczykiewiczowski do szafy";

// The widest rows the dashboard has to fit: a long first name without a break, a large amount and
// the longest status. Dated ahead, so they come first whatever other tests order. The e-mail is
// unique, so a search finds exactly these orders.
export async function addWideOrders(): Promise<{
  numbers: number[];
  email: string;
  remove: () => Promise<void>;
}> {
  const ids = Array.from({ length: 5 }, () => `e2e-wide-${randomUUID()}`);
  // Far above the sequence, so the number never meets one of a real order.
  const firstNumber = randomInt(10_000, 90_000);
  const email = `wide.${randomUUID()}@example.com`;
  await runOnE2eDatabase(
    `INSERT INTO "Order" ("id", "number", "status", "accessTokenHash", "accessTokenExpiresAt",
       "email", "emailHmac", "phone", "customerName", "shippingCarrier", "shippingName",
       "shippingGross", "shippingVatRate", "itemsGross", "totalGross", "estimatedDispatchDays",
       "paymentMethod", "createdAt")
     SELECT "id", $2::int + "position", 'AWAITING_PAYMENT', "id", now() + interval '1 day',
       $3, 'e2e', '600100200', 'Konstantynopolitańczykiewiczowski Jan',
       'INPOST_LOCKER', 'InPost Paczkomat', 0, 23, 1234567, 1234567, 2, 'BANK_TRANSFER',
       now() + interval '1 hour'
     FROM unnest($1::text[]) WITH ORDINALITY AS "row" ("id", "position")`,
    [ids, firstNumber, email],
  );
  await runOnE2eDatabase(
    `INSERT INTO "OrderItem" ("id", "orderId", "name", "sku", "unitGross", "regularUnitGross",
       "vatRate", "quantity", "lineTotalGross", "dispatchDays")
     SELECT "id" || '-item', "id", $2, 'E2E-WIDE', 1234567, 1234567, 23, 1, 1234567, 2
     FROM unnest($1::text[]) AS "row" ("id")`,
    [ids, wideItemName],
  );
  return {
    numbers: ids.map((_, index) => firstNumber + index + 1),
    email,
    remove: async () => {
      await runOnE2eDatabase(`DELETE FROM "OrderItem" WHERE "orderId" = ANY($1::text[])`, [ids]);
      await runOnE2eDatabase(`DELETE FROM "OrderEvent" WHERE "orderId" = ANY($1::text[])`, [ids]);
      await runOnE2eDatabase(`DELETE FROM "Order" WHERE "id" = ANY($1::text[])`, [ids]);
    },
  };
}

// RFC 6238 TOTP (SHA-1, 6 digits, 30 s) from the Base32 secret shown on the setup page.
export function totp(secret: string, at = Date.now()): string {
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
export async function signedInAdmin(
  page: Page,
  tag: string,
): Promise<{ email: string; secret: string }> {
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
  return { email, secret };
}

// What a category test left behind, by the end of its address. A test deletes its category in the
// panel, which also refreshes the shop; this is for the redirects and for a test that failed.
export async function removeCategories(code: string): Promise<void> {
  const slugs = `%-${code}%`;
  await runOnE2eDatabase(
    `DELETE FROM "FaqItem" WHERE "categoryId" IN
       (SELECT "id" FROM "Category" WHERE "slug" LIKE $1)`,
    [slugs],
  );
  await runOnE2eDatabase(`DELETE FROM "Category" WHERE "slug" LIKE $1`, [slugs]);
  await runOnE2eDatabase(`DELETE FROM "Redirect" WHERE "fromPath" LIKE '/kategoria/' || $1`, [
    slugs,
  ]);
}

// A plain photo to upload.
export const testPhoto = async (name: string, background: string) => ({
  name,
  mimeType: "image/png",
  buffer: await sharp({ create: { width: 800, height: 600, channels: 3, background } })
    .png()
    .toBuffer(),
});

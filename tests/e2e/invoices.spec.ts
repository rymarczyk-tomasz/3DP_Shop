import { createHash, randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { addTransferOrder, runOnE2eDatabase, signedInAdmin } from "./admin";
import { expectEmail } from "./mailpit";
import { expectNoSidewaysScroll } from "./page-checks";
import { resetAuthRateLimits } from "./rate-limits";

// Stage 13, on the mock provider: an invoice after the payment, its correction after a refund, the
// PDF for the admin and the customer, and "Wystaw fakturę" for an order without one. One test,
// because every admin needs a fresh account with 2FA.

test.beforeEach(async () => {
  await resetAuthRateLimits();
});

const company = {
  nip: "1234563218",
  companyName: "Strzelnica Testowa sp. z o.o.",
  address: { street: "Leśna 1", postalCode: "00-001", city: "Warszawa", country: "PL" },
};

async function expectPdf(page: Page, button: string, fileName: string) {
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: button }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe(fileName);
  expect((await readFile(await file.path())).subarray(0, 4).toString()).toBe("%PDF");
}

test("an order gets its invoice and correction, and the PDF reaches the customer", async ({
  page,
}) => {
  test.slow();
  await page.setViewportSize({ width: 1440, height: 900 });
  const { email: adminEmail } = await signedInAdmin(page, "invoices");
  const order = await addTransferOrder();
  const plain = await addTransferOrder();
  const token = randomBytes(32).toString("base64url");
  // The order belongs to the signed-in account, so its panel shows the customer's side as well.
  await runOnE2eDatabase(
    `UPDATE "Order" SET "wantsInvoice" = true, "invoiceData" = $2, "accessTokenHash" = $3,
       "userId" = (SELECT "id" FROM "user" WHERE "email" = $4)
     WHERE "id" = $1`,
    [
      order.id,
      JSON.stringify(company),
      createHash("sha256").update(token).digest("hex"),
      adminEmail,
    ],
  );
  const own = order.number;
  const button = (name: string | RegExp) => page.getByRole("button", { name });
  const dialog = page.getByRole("dialog");
  // Issued after the response, so the page opened a moment too early does not have it yet.
  const expectOnReload = (text: string | RegExp) =>
    expect(async () => {
      await page.reload();
      await expect(page.getByText(text).first()).toBeVisible({ timeout: 2000 });
    }).toPass({ timeout: 20_000 });

  try {
    await test.step("the payment brings the invoice", async () => {
      await page.goto(`/admin/zamowienia/${order.number}`);
      await expect(page.getByText("NIP 1234563218")).toBeVisible();
      await expect(button("Wystaw fakturę")).toBeHidden();
      await button("Potwierdź przelew").click();
      await dialog.getByRole("button", { name: "Tak, wpłynęła cała kwota" }).click();
      await expect(dialog).toBeHidden();
      await expectOnReload(`Faktura VAT TEST-FV/${own}`);
      await expectEmail(order.email, `Faktura TEST-FV/${own} do zamówienia ${order.number} – 3DP`);
      await expectPdf(page, `Pobierz PDF: TEST-FV/${own}`, `TEST-FV-${own}.pdf`);
      await expect(button("Wystaw fakturę")).toBeHidden();
    });

    await test.step("the refund brings the correction", async () => {
      await button("Zwrot pieniędzy").click();
      await dialog.getByRole("button", { name: /^Zapisz zwrot 59,99/ }).click();
      await expect(dialog).toBeHidden();
      await expectOnReload(`Faktura korygująca TEST-KOR/${own}-`);
      await page.setViewportSize({ width: 360, height: 780 });
      await expectNoSidewaysScroll(page);
    });

    await test.step("the customer finds both at the order link and in the account", async () => {
      await page.goto(`/zamowienie/${token}`);
      await expect(button(/^Pobierz korektę TEST-KOR/)).toBeVisible();
      await expectNoSidewaysScroll(page);
      await expectPdf(page, `Pobierz fakturę TEST-FV/${own}`, `TEST-FV-${own}.pdf`);
      await expect(page.getByText("Plik pobrany.")).toBeVisible();

      await page.goto("/konto");
      await expect(button(/^Pobierz korektę TEST-KOR/)).toBeVisible();
      await expectNoSidewaysScroll(page);
      await expectPdf(page, `Pobierz fakturę TEST-FV/${own}`, `TEST-FV-${own}.pdf`);
    });

    await test.step("the admin issues an invoice nobody asked for at checkout", async () => {
      await page.goto(`/admin/zamowienia/${plain.number}`);
      await button("Potwierdź przelew").click();
      await dialog.getByRole("button", { name: "Tak, wpłynęła cała kwota" }).click();
      await expect(dialog).toBeHidden();
      await button("Wystaw fakturę").click();
      const box = (await dialog.boundingBox())!;
      expect(box.x + box.width).toBeLessThanOrEqual(360);
      await dialog.getByLabel("NIP").fill("1234563219");
      await dialog.getByLabel("Nazwa firmy").fill(company.companyName);
      await dialog.getByLabel("Ulica i numer").fill(company.address.street);
      await dialog.getByLabel("Kod pocztowy").fill(company.address.postalCode);
      await dialog.getByLabel("Miejscowość").fill(company.address.city);
      await dialog.getByRole("button", { name: "Wystaw fakturę" }).click();
      await expect(dialog.getByLabel("NIP")).toHaveAttribute("aria-invalid", "true");
      await dialog.getByLabel("NIP").fill(company.nip);
      await dialog.getByRole("button", { name: "Pobierz z GUS" }).click();
      await expect(dialog.getByLabel("Ulica i numer")).toHaveValue("Testowa 1/2");
      await dialog.getByRole("button", { name: "Wystaw fakturę" }).click();
      await expect(dialog).toBeHidden();
      await expect(page.getByText("Dokument jest gotowy.")).toBeVisible();
      const number = `TEST-FV/${plain.number}`;
      await expect(page.getByText(`Faktura VAT ${number}`)).toBeVisible();
      await expectEmail(plain.email, `Faktura ${number} do zamówienia ${plain.number} – 3DP`);
    });
  } finally {
    await order.remove();
    await plain.remove();
  }
});

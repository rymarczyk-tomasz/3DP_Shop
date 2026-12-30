import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { newEmail, password, register } from "./accounts";
import { addDeliveredOrder, runOnE2eDatabase, signedInAdmin, totp } from "./admin";
import { expectEmail } from "./mailpit";
import { expectNoSidewaysScroll } from "./page-checks";
import { resetAuthRateLimits } from "./rate-limits";

// Stage 12c: a customer without an account asks for a copy of the data and for its removal. Runs
// in every project; the viewport is set here. Accounts, blockers and refused codes are in
// tests/integration/admin-customers.test.ts.

test.beforeEach(async () => {
  await resetAuthRateLimits();
});

test("admin finds a customer, downloads the data and deletes it", async ({ page }) => {
  test.slow();
  await page.setViewportSize({ width: 1440, height: 900 });
  const { secret } = await signedInAdmin(page, "admin-customers");
  const order = await addDeliveredOrder();
  // A guest of their own: the orders of the other tests share one pseudonym.
  await runOnE2eDatabase(`UPDATE "Order" SET "emailHmac" = $2 WHERE "id" = $1`, [
    order.id,
    `e2e-${randomUUID()}`,
  ]);

  try {
    await test.step("the search keeps the e-mail out of the address", async () => {
      await page
        .getByRole("navigation", { name: "Menu panelu" })
        .getByRole("link", { name: "Klienci" })
        .click();
      await expect(page).toHaveURL(/\/admin\/klienci$/);
      await expect(page.getByRole("table", { name: "Lista klientów" })).toBeVisible();
      // Cleared before the answer is here: the names it holds must not come back.
      const search = page.getByRole("searchbox", { name: "Szukaj klienta" });
      let answer = () => {};
      const held = new Promise<void>((resolve) => (answer = resolve));
      await page.route("**/admin/klienci", async (route) => {
        if (route.request().method() === "POST") await held;
        await route.continue();
      });
      const clear = page.getByRole("button", { name: "Wyczyść wyszukiwanie" });
      // The button appears once React runs the form. A click before that only reloads the page.
      await expect(async () => {
        await search.fill("");
        await search.fill(order.email);
        await expect(clear).toBeVisible({ timeout: 1_000 });
      }).toPass();
      await page.getByRole("button", { name: "Szukaj", exact: true }).click();
      await clear.click();
      answer();
      await expect(page.getByRole("button", { name: "Szukaj", exact: true })).toBeEnabled();
      await expect(page.getByText(/^Znaleziono/)).toHaveCount(0);
      await page.unroute("**/admin/klienci");

      await search.fill(order.email);
      await page.getByRole("button", { name: "Szukaj", exact: true }).click();
      await expect(page.getByText("Znaleziono: 1")).toBeVisible();
      expect(page.url()).not.toContain("actions");
      await expectNoSidewaysScroll(page);
      await page.getByRole("link", { name: "Otwórz klienta: Anna Testowa" }).click();
      await expect(page.getByRole("heading", { level: 1, name: "Anna Testowa" })).toBeVisible();
    });

    await test.step("the order leads to the same page and back", async () => {
      await page.getByRole("link", { name: `Otwórz zamówienie ${order.number}` }).click();
      await page.getByRole("link", { name: "Dane i zamówienia klienta" }).click();
      await expect(page).toHaveURL(new RegExp(`/admin/klienci/zamowienie/${order.number}$`));
    });

    await test.step("the copy of the data downloads", async () => {
      const download = page.waitForEvent("download");
      await page.getByRole("button", { name: "Pobierz dane (JSON)" }).click();
      const file = await download;
      expect(file.suggestedFilename()).toMatch(/^dane-klienta-\d{4}-\d{2}-\d{2}\.json$/);
      expect(await readFile(await file.path(), "utf8")).toContain(order.email);
    });

    await test.step("an open return holds the deletion back", async () => {
      await expect(page.getByText("Klient ma otwarte zgłoszenie")).toBeVisible();
      await expect(page.getByRole("button", { name: "Usuń dane klienta" })).toHaveCount(0);
      await runOnE2eDatabase(
        `UPDATE "ReturnRequest" SET "status" = 'REJECTED' WHERE "orderId" = $1`,
        [order.id],
      );
      await page.reload();
    });

    await test.step("at 360 px the page and the dialog fit", async () => {
      await page.setViewportSize({ width: 360, height: 780 });
      await expectNoSidewaysScroll(page);
      await page.getByRole("button", { name: "Usuń dane klienta" }).click();
      await expect(page.getByRole("dialog")).toBeVisible();
      await expectNoSidewaysScroll(page);
    });

    await test.step("the deletion needs the password and the code", async () => {
      const dialog = page.getByRole("dialog");
      await dialog.getByRole("button", { name: "Usuń na zawsze" }).click();
      await expect(dialog.getByLabel("Hasło do panelu")).toHaveAttribute("aria-invalid", "true");
      await dialog.getByLabel("Hasło do panelu").fill(password);
      await dialog.getByLabel("Kod z aplikacji (6 cyfr)").fill(totp(secret));
      await dialog.getByRole("button", { name: "Usuń na zawsze" }).click();
      await expect(page).toHaveURL(/\/admin\/klienci\?usunieto=tak$/);
      await expect(page.getByText("Dane klienta usunięte.")).toBeVisible();
      await expectNoSidewaysScroll(page);
      await expectEmail(order.email, "Twoje dane w 3DP zostały usunięte");
    });

    await test.step("nothing personal is left", async () => {
      const gone = await page.goto(`/admin/klienci/zamowienie/${order.number}`);
      expect(gone?.status()).toBe(404);
      await page.goto(`/admin/zamowienia/${order.number}`);
      await expect(page.getByText("Dane klienta usunięte")).toBeVisible();
      await expect(page.getByText(order.email)).toHaveCount(0);
    });
  } finally {
    await order.remove();
  }
});

test("admin sees who has not confirmed the e-mail and sends the link again", async ({ page }) => {
  test.slow();
  const email = newEmail("unconfirmed");
  await register(page, email);
  await signedInAdmin(page, "admin-unconfirmed");
  await page.goto("/admin/klienci");
  await page.getByRole("link", { name: /^Niepotwierdzone konta \(\d+\)$/ }).click();
  await expect(page).toHaveURL(/\?konta=niepotwierdzone$/);
  const row = page.getByRole("row").filter({ hasText: email });
  await expect(row.getByText(/^Niepotwierdzone od /).filter({ visible: true })).toBeVisible();
  await page.setViewportSize({ width: 360, height: 780 });
  await expectNoSidewaysScroll(page);

  await row.getByRole("link", { name: /^Otwórz klienta/ }).click();
  await page.getByRole("button", { name: "Wyślij link ponownie" }).click();
  await expect(page.getByText("Wysłaliśmy nowy link. Działa 24 godziny.")).toBeVisible();
  await expectNoSidewaysScroll(page);
  await page.getByRole("link", { name: "Wszyscy klienci" }).click();
  await expect(page).toHaveURL(/\?konta=niepotwierdzone$/);
});

import { expect, test } from "@playwright/test";
import { newEmail } from "./accounts";
import { addTransferOrder, runOnE2eDatabase, signedInAdmin } from "./admin";
import { expectEmail, findMessages, linkIn } from "./mailpit";
import { expectNoSidewaysScroll } from "./page-checks";
import { resetAuthRateLimits } from "./rate-limits";

// Stage 14d-1: wrong details of an order put right, the slip for its parcel, and a parcel that
// comes back. One test, because every admin needs a fresh account with 2FA. Runs in every project.

test.beforeEach(async ({ page }) => {
  await resetAuthRateLimits();
  await page.emulateMedia({ reducedMotion: "reduce" });
});

test("admin corrects an order, prints its slip and sees its parcel come back", async ({
  page,
  browser,
}) => {
  test.slow();
  await page.setViewportSize({ width: 1440, height: 900 });
  await signedInAdmin(page, "admin-correct");
  const order = await addTransferOrder();
  const { id, number } = order;
  const rightEmail = newEmail("poprawiony");
  const heading = page.getByRole("heading", { level: 1 });

  try {
    await test.step("the form refuses what the checkout refuses", async () => {
      await page.goto(`/admin/zamowienia/${number}`);
      await expect(page.getByRole("link", { name: "Kartka do paczki" })).toHaveCount(0);
      await page.getByRole("link", { name: "Popraw dane" }).click();
      await expect(heading).toHaveText(`Popraw dane zamówienia #${number}`);
      const phone = page.getByLabel("Telefon");
      await phone.fill("123");
      await page.getByRole("button", { name: "Zapisz zmiany" }).click();
      await expect(phone).toHaveAttribute("aria-invalid", "true");
      await phone.fill("600 300 400");
    });

    await test.step("a new locker and e-mail are saved, and the customer gets a new link", async () => {
      await page.getByLabel("E-mail", { exact: true }).fill(rightEmail);
      await page.getByRole("button", { name: /Zmień|Szukaj na liście/ }).click();
      const lockers = page.getByRole("dialog", { name: "Wybierz paczkomat" });
      await lockers.getByLabel("Szukaj paczkomatu").fill("Kraków");
      await lockers.getByRole("button", { name: "Wybierz Paczkomat MCK03K" }).click();
      await expect(lockers).toBeHidden();
      for (const width of [768, 360, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        await expectNoSidewaysScroll(page, `the correction at ${width} px`);
      }
      await page.getByRole("button", { name: "Zapisz zmiany" }).click();
      await expect(page.getByRole("status").filter({ hasText: "Zapisano zmiany." })).toBeVisible();
      await page.getByRole("link", { name: `Zamówienie #${number}` }).click();
      await expect(page.getByText("Paczkomat MCK03K").first()).toBeVisible();
      await expect(page.getByRole("link", { name: rightEmail })).toBeVisible();
      await expect(
        page.getByText("Poprawione dane: e-mail, telefon, paczkomat", { exact: true }),
      ).toBeVisible();
    });

    // The first confirmation of this order never left, so it goes out now, and only here.
    await test.step("the confirmation goes to the right address with a link that works", async () => {
      const message = await expectEmail(rightEmail, `Potwierdzenie zamówienia ${number} – 3DP`);
      const guest = await browser.newPage();
      await guest.goto(await linkIn(message, "/zamowienie/"));
      await expect(guest.getByRole("heading", { level: 1 })).toHaveText(`Zamówienie ${number}`);
      await guest.close();
      expect(await findMessages(order.email)).toHaveLength(0);
    });

    await test.step("the slip lists the parcel without prices, and prints alone", async () => {
      await runOnE2eDatabase(`UPDATE "Order" SET "status" = 'PAID' WHERE "id" = $1`, [id]);
      await page.reload();
      await page.getByRole("link", { name: "Kartka do paczki" }).click();
      await expect(heading).toHaveText(`Zamówienie ${number}`);
      const slip = page.getByRole("article");
      await expect(slip).toContainText("Anna Testowa");
      await expect(slip).toContainText("Paczkomat MCK03K");
      await expect(slip).toContainText("Uchwyt na zamówienie");
      await expect(slip).toContainText("Razem sztuk: 1");
      await expect(slip).not.toContainText("zł");
      await expect(slip).not.toContainText(rightEmail);
      await page.setViewportSize({ width: 360, height: 780 });
      await expectNoSidewaysScroll(page, "the slip");
      await page.setViewportSize({ width: 1440, height: 900 });
      // Paper is light, also from the dark theme.
      await page.emulateMedia({ media: "print", colorScheme: "dark" });
      await expect(slip.locator('img[src*="ciemne"]')).toBeVisible();
      await expect(slip.locator('img[src*="jasne"]')).toBeHidden();
      await expect(page.getByRole("navigation", { name: "Menu panelu" })).toBeHidden();
      await expect(page.getByRole("button", { name: "Drukuj" })).toBeHidden();
      await expect(slip).toBeVisible();
      await page.emulateMedia({ media: "screen", colorScheme: null });
    });

    await test.step("a parcel on its way back is on the dashboard, and nothing can be corrected", async () => {
      await runOnE2eDatabase(`UPDATE "Order" SET "status" = 'SHIPPED' WHERE "id" = $1`, [id]);
      await runOnE2eDatabase(
        `INSERT INTO "Shipment" ("id", "orderId", "carrier", "provider", "status",
           "trackingNumber", "statusChangedAt")
         VALUES ($1 || '-parcel', $1, 'INPOST_LOCKER', 'mock', 'RETURNED', 'E2E-RETURNED',
           now() - interval '400 days')`,
        [id],
      );
      await page
        .getByRole("navigation", { name: "Menu panelu" })
        .getByRole("link", { name: "Pulpit" })
        .click();
      await expect(page.getByRole("heading", { name: "Paczki do sprawdzenia" })).toBeVisible();
      await page
        .getByRole("link", { name: `#${number}`, exact: true })
        .first()
        .click();
      await expect(page.getByRole("article").getByText("Paczka wraca")).toBeVisible();
      await expect(page.getByRole("link", { name: "Popraw dane" })).toHaveCount(0);
      await page.goto(`/admin/zamowienia/${number}/dane`);
      await expect(page.getByText("Tych danych nie można teraz poprawić")).toBeVisible();
    });
  } finally {
    await order.remove();
  }
});

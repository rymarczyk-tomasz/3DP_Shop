import { expect, test } from "@playwright/test";
import { signedInAdmin, withSettingsToItself } from "./admin";
import { expectNoSidewaysScroll } from "./page-checks";
import { resetAuthRateLimits } from "./rate-limits";

// Stage 12b-1: delivery, payments, the bar above the header, the sender and the integrations. Runs
// in every project; the viewport is set here. Other specs order in the same shop, so this one only
// saves what does not change an order; refused methods and prices are in
// tests/integration/admin-shipping.test.ts.

test.beforeEach(async () => {
  await resetAuthRateLimits();
});

test("admin sets delivery and payments and checks the integrations", async ({ page, context }) => {
  test.setTimeout(300_000);
  await page.setViewportSize({ width: 1440, height: 1000 });

  await withSettingsToItself(async () => {
    await signedInAdmin(page, "admin-shipping");
    const shop = await context.newPage();
    const bar = shop.getByText(/^Darmowa dostawa od/);
    const save = async () => {
      await page.getByRole("button", { name: "Zapisz zmiany" }).click();
      await expect(page.getByRole("status").filter({ hasText: "Zapisano zmiany." })).toBeVisible();
    };
    const dispatchTime = page.getByLabel("Czas wysyłki w pasku nad nagłówkiem");

    await page
      .getByRole("navigation", { name: "Menu panelu" })
      .getByRole("link", { name: "Wysyłka i płatności" })
      .click();
    await expect(page).toHaveURL(/\/admin\/wysylka$/);
    await shop.goto("/");
    await expect(bar).toContainText("Wysyłka w 24–48 h");

    await test.step("the form says what is wrong", async () => {
      const locker = page.getByRole("group", { name: "InPost Paczkomat" });
      const price = locker.getByLabel("Cena brutto (zł)");
      await expect(price).toHaveValue("15,99");
      await price.fill("dużo");
      await page.getByRole("button", { name: "Zapisz zmiany" }).click();
      await expect(locker.getByText(/^Podaj kwotę do 1000 zł/)).toBeVisible();
      await expect(price).toBeFocused();
      await price.fill("15,99");
    });

    await test.step("it warns when customers could not order", async () => {
      const names = ["BLIK", "Płatność online", "Przelew tradycyjny"];
      const warning = page.getByText(/potrzebna jest co najmniej jedna działająca metoda/);
      for (const name of names) await page.getByRole("switch", { name }).click();
      await expect(warning).toBeVisible();
      for (const name of names) await page.getByRole("switch", { name }).click();
      await expect(warning).toBeHidden();
    });

    await test.step("a save shows in the shop at once", async () => {
      await dispatchTime.fill("3 dni");
      await page
        .getByRole("group", { name: "Kurier InPost" })
        .getByLabel("Opis (opcjonalnie)")
        .fill("Kurier dzwoni przed dostawą");
      await save();
      await shop.reload();
      await expect(bar).toContainText("Wysyłka w 3 dni");

      await shop.goto("/produkt/uchwyt-magnetyczny-na-pistolet-2-magazynki");
      await shop.getByRole("button", { name: "Dodaj do koszyka", exact: true }).click();
      await expect(shop.getByText(/Dodano do koszyka/)).toBeVisible();
      await shop.goto("/kasa");
      await expect(shop.getByText("Kurier dzwoni przed dostawą")).toBeVisible();
    });

    await test.step("a form opened earlier in another tab does not overwrite it", async () => {
      const tab = await context.newPage();
      await tab.goto("/admin/wysylka");
      await tab.getByLabel("Czas wysyłki w pasku nad nagłówkiem").fill("tydzień");
      await dispatchTime.fill("");
      await save();
      await tab.getByRole("button", { name: "Zapisz zmiany" }).click();
      await expect(tab.getByRole("alert").filter({ hasText: "w innej karcie" })).toBeVisible();
      await tab.close();
      // An empty field takes its part out of the bar.
      await shop.goto("/");
      await expect(bar).toBeVisible();
      await expect(bar).not.toContainText("Wysyłka w");
    });

    await test.step("the connection to the mail server is tested", async () => {
      await expect(page.getByText(/Brakuje w \.env: P24_MERCHANT_ID/)).toBeVisible();
      await page.getByRole("button", { name: "Testuj połączenie: Poczta (SMTP)" }).click();
      await expect(
        page.getByRole("status").filter({ hasText: "Poczta (SMTP): połączenie działa." }),
      ).toBeVisible();
    });

    const expectToFit = async (name: string) => {
      for (const width of [1280, 768, 360]) {
        await page.setViewportSize({ width, height: 780 });
        await expectNoSidewaysScroll(page, `${name} at ${width} px`);
        await expect(page.getByRole("button", { name: "Zapisz zmiany" })).toBeInViewport();
      }
      await page.setViewportSize({ width: 1440, height: 1000 });
    };
    await expectToFit("the shipping form");

    await test.step("the sender of parcels has a page of its own", async () => {
      await page.getByRole("link", { name: "Dane nadawcy" }).click();
      await expect(page).toHaveURL(/\/admin\/wysylka\/nadawca$/);
      await page.getByLabel("Kod paczkomatu nadania").fill("XYZ99X");
      await page.getByRole("button", { name: "Zapisz zmiany" }).click();
      await expect(page.getByText(/Nie ma takiego paczkomatu/).first()).toBeVisible();
      await page.getByLabel("Kod paczkomatu nadania").fill("MCK01A");
      await save();
      await expectToFit("the sender form");
    });

    // The database is put back afterwards; this also refreshes the bar in the cache.
    await test.step("the settings go back to what they were", async () => {
      await page.getByRole("link", { name: "Wysyłka i płatności" }).first().click();
      await expect(page).toHaveURL(/\/admin\/wysylka$/);
      await dispatchTime.fill("24–48 h");
      await page
        .getByRole("group", { name: "Kurier InPost" })
        .getByLabel("Opis (opcjonalnie)")
        .fill("");
      await save();
      await shop.reload();
      await expect(bar).toContainText("Wysyłka w 24–48 h");
    });
  });
});

import { expect, test } from "@playwright/test";
import { newEmail } from "./accounts";
import {
  addProduct,
  removeOrdersOf,
  runOnE2eDatabase,
  signedInAdmin,
  withSettingsToItself,
} from "./admin";
import { acceptAndOrder, fillCourierOrder, orderPage } from "./checkout-steps";
import { expectAccessible, expectNoSidewaysScroll, readJsonLd } from "./page-checks";
import { resetAuthRateLimits } from "./rate-limits";

// The whole way of a review: the box at the checkout, the form behind the order link, the decision
// in the panel and the product page. The e-mail, the limits and every refusal are in
// tests/integration/reviews.test.ts.

test.beforeEach(async ({ page }) => {
  await resetAuthRateLimits();
  await page.emulateMedia({ reducedMotion: "reduce" });
});

test("a guest reviews a delivered product and the owner publishes it", async ({ page }) => {
  test.setTimeout(240_000);
  const email = newEmail("opinia");
  const product = await addProduct();
  try {
    await withSettingsToItself(async () => {
      await signedInAdmin(page, "admin-reviews");
      await page.goto("/admin/ustawienia");
      await page.getByRole("link", { name: "Ustawienia opinii" }).click();
      await expect(page.getByRole("heading", { name: "Opinie klientów", level: 1 })).toBeVisible();
      const collect = page.getByRole("switch", { name: /Pytaj w kasie o zgodę/ });
      const enabled = page.getByRole("switch", { name: "Opinie włączone" });
      await expect(collect).not.toBeChecked();
      await expect(enabled).not.toBeChecked();
      await collect.check();
      await enabled.check();
      await page.getByRole("button", { name: "Zapisz zmiany" }).click();
      await expect(page.getByRole("status").filter({ hasText: "Zapisano zmiany." })).toBeVisible();

      await fillCourierOrder(page, email, `/produkt/${product.slug}`);
      // The account of the admin fills in its own address.
      await page.getByLabel("Imię i nazwisko").fill("Jan Testowy");
      await page.getByLabel("E-mail", { exact: true }).fill(email);
      await page.getByRole("radio", { name: /Przelew tradycyjny/ }).check();
      const box = page.getByRole("checkbox", { name: /prośbą o opinię/ });
      await expect(box).not.toBeChecked();
      await box.check();
      await acceptAndOrder(page);
      await expect(page).toHaveURL(orderPage);
      const orderUrl = page.url();
      // Nothing to review yet, but the wish for the e-mail can be taken back.
      await expect(page.getByRole("link", { name: "Wystaw opinię" })).toHaveCount(0);
      await expect(page.getByRole("link", { name: /Nie chcę e-maila/ })).toBeVisible();

      const order = `(SELECT "id" FROM "Order" WHERE "email" = $1)`;
      await runOnE2eDatabase(
        `INSERT INTO "OrderEvent" ("id", "orderId", "type", "actor", "createdAt")
         SELECT "id" || '-delivered', "id", 'STATUS_DELIVERED', 'e2e', now() FROM "Order"
         WHERE "id" = ${order}`,
        [email],
      );
      await runOnE2eDatabase(`UPDATE "Order" SET "status" = 'DELIVERED' WHERE "id" = ${order}`, [
        email,
      ]);

      await page.goto(orderUrl);
      await page.getByRole("link", { name: "Wystaw opinię" }).click();
      await expect(page).toHaveURL(`${orderUrl}/opinia`);
      await expect(page.getByLabel("Podpis pod opinią")).toHaveValue("Jan");
      await expectAccessible(page, "review form");
      await expectNoSidewaysScroll(page, "review form");

      const text = page.getByLabel("Opinia (opcjonalnie)");
      await text.fill("Trzyma mocno.\nPolecam!");
      await page.getByRole("button", { name: "Wyślij opinię" }).click();
      await expect(page.getByText("Wybierz też ocenę w gwiazdkach.")).toBeVisible();
      // The keyboard moves between the stars.
      const stars = page.getByRole("group", { name: "Ocena" });
      await stars.getByRole("radio", { name: "3 z 5: przeciętny" }).focus();
      await page.keyboard.press("Space");
      await page.keyboard.press("ArrowRight");
      await expect(stars.getByRole("radio", { name: "4 z 5: dobry" })).toBeChecked();
      await page.getByRole("button", { name: "Wyślij opinię" }).click();
      await expect(page.getByText(/Dziękujemy! Opinia czeka/)).toBeFocused();
      await expect(page.getByText("Czeka na sprawdzenie", { exact: true })).toBeVisible();
      await expectAccessible(page, "written review");

      await page.goto("/admin/opinie");
      await expect(page.getByText(/Niska ocena nie jest powodem do odrzucenia/)).toBeVisible();
      const item = page.getByRole("listitem").filter({ hasText: product.name });
      await expect(item).toContainText("Polecam!");
      await expectAccessible(page, "reviews in the panel");
      await expectNoSidewaysScroll(page, "reviews in the panel");
      await item.getByRole("button", { name: /^Opublikuj/ }).click();
      await expect(item.getByText("Opinia jest na stronie produktu.")).toBeVisible();

      await page.goto(`/produkt/${product.slug}`);
      const section = page.locator("#opinie");
      await expect(section.getByRole("heading", { name: "Opinie klientów" })).toBeVisible();
      await expect(section).toContainText("Trzyma mocno.");
      await expect(section).toContainText("tylko ktoś, kto kupił ten produkt");
      expect(await readJsonLd(page, "Product")).toMatchObject({
        aggregateRating: { ratingValue: 4, reviewCount: 1 },
        review: [{ author: { name: "Jan" }, reviewBody: "Trzyma mocno.\nPolecam!" }],
      });
      await expectAccessible(page, "product with a review");
      await expectNoSidewaysScroll(page, "product with a review");

      await page.goto("/admin/opinie");
      await item.getByRole("button", { name: "Wycofaj" }).click();
      const dialog = page.getByRole("dialog", { name: "Wycofać opinię ze sklepu?" });
      await expect(dialog.getByRole("button", { name: "Wycofaj opinię" })).toBeDisabled();
      await dialog.getByLabel(/^Powód/).selectOption("na prośbę autora");
      await expectAccessible(page, "taking a review down");
      await dialog.getByRole("button", { name: "Wycofaj opinię" }).click();
      await expect(dialog).toBeHidden();
      await expect(item.getByText("Powód: na prośbę autora.")).toBeVisible();
      await page.goto(`/produkt/${product.slug}`);
      await expect(page.locator("#opinie")).toHaveCount(0);
      expect(await readJsonLd(page, "Product")).not.toHaveProperty("aggregateRating");
    });
  } finally {
    await removeOrdersOf(email);
    await product.remove();
  }
});

test("a guest takes back the wish for the e-mail", async ({ page }) => {
  test.setTimeout(120_000);
  const email = newEmail("rezygnacja-opinia");
  try {
    await withSettingsToItself(async () => {
      await runOnE2eDatabase(
        `INSERT INTO "StoreSetting" ("key", "value") VALUES ('reviews', $1)
         ON CONFLICT ("key") DO UPDATE SET "value" = $1`,
        [JSON.stringify({ enabledSince: null, collectConsent: true })],
      );
      await fillCourierOrder(page, email);
      await page.getByRole("radio", { name: /Przelew tradycyjny/ }).check();
      await page.getByRole("checkbox", { name: /prośbą o opinię/ }).check();
      await expectNoSidewaysScroll(page, "checkout with the box");
      await acceptAndOrder(page);
      await expect(page).toHaveURL(orderPage);
      const orderUrl = page.url();

      const href = await page.getByRole("link", { name: /Nie chcę e-maila/ }).getAttribute("href");
      const response = await page.goto(href ?? "");
      expect(response?.headers()).toMatchObject({
        "referrer-policy": "no-referrer",
        "x-robots-tag": expect.stringContaining("noindex"),
      });
      await expectAccessible(page, "withdrawal");
      await expectNoSidewaysScroll(page, "withdrawal");
      // Only the button withdraws, so opening the page again still asks.
      await page.reload();
      await page.getByRole("button", { name: "Nie chcę prośby o opinię" }).click();
      await expect(page.getByText(/Nie wyślemy już prośby/)).toBeFocused();
      await page.goto(orderUrl);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(page.getByRole("link", { name: /Nie chcę e-maila/ })).toHaveCount(0);
    });
  } finally {
    await removeOrdersOf(email);
  }
  await page.goto("/opinie/rezygnacja/abc");
  await expect(page.getByText(/Ten link jest niepełny/)).toBeVisible();
});

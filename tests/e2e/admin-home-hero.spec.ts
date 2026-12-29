import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { signedInAdmin, testPhoto, withSettingsToItself } from "./admin";
import { expectNoSidewaysScroll } from "./page-checks";
import { resetAuthRateLimits } from "./rate-limits";

// Stage 14d: the first card of the home page edited in the panel. The headline and the main button
// stay as they are, because other specs read them at the same time. Refused links, versions and
// photos are in tests/integration/admin-home-hero.test.ts. Runs in every project; the viewport is
// set here.

test.beforeEach(async () => {
  await resetAuthRateLimits();
});

test("admin changes the first card of the home page", async ({ page, context }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 1440, height: 1000 });

  await withSettingsToItself(async () => {
    await signedInAdmin(page, "admin-home-hero");
    const shop = await context.newPage();
    const code = randomUUID().slice(0, 8);
    const description = page.getByLabel("Tekst pod hasłem");
    const secondLabel = page.getByLabel("Tekst drugiego przycisku");
    const secondHref = page.getByLabel("Adres drugiego przycisku");
    const save = async () => {
      await page.getByRole("button", { name: "Zapisz zmiany" }).click();
      await expect(page.getByRole("status").filter({ hasText: "Zapisano zmiany." })).toBeVisible();
    };

    await page
      .getByRole("navigation", { name: "Menu panelu" })
      .getByRole("link", { name: "Ustawienia" })
      .click();
    await page.getByRole("link", { name: "Zmień pierwszą kartę" }).click();
    await expect(page).toHaveURL(/\/admin\/ustawienia\/strona-glowna$/);
    // The form opens with what the shop shows now.
    await expect(page.getByLabel("Hasło", { exact: true })).toHaveValue(
      "Porządek w szafie na broń.",
    );
    const before = {
      description: await description.inputValue(),
      label: await secondLabel.inputValue(),
      href: await secondHref.inputValue(),
    };

    try {
      await test.step("a link out of the shop and a photo without a text are refused", async () => {
        await secondHref.fill("https://example.com");
        // The message appears when the field is left and moves the short page, so not during a click.
        await secondHref.press("Tab");
        await page
          .locator('input[type="file"]')
          .setInputFiles(await testPhoto("hero.png", "#336699"));
        await expect(page.getByRole("button", { name: "Usuń zdjęcie" })).toBeVisible();
        await page.getByRole("button", { name: "Zapisz zmiany" }).click();
        await expect(
          page.getByText("Wpisz adres strony sklepu, na przykład /sklep."),
        ).toBeVisible();
        await expect(secondHref).toBeFocused();
      });

      await test.step("a save shows on the home page at once", async () => {
        await description.fill(`Tekst z panelu ${code}.`);
        await secondLabel.fill("Zobacz organizery");
        await secondHref.fill("/kategoria/organizery");
        await page.getByLabel("Opis zdjęcia").fill(`Zdjęcie ${code}`);
        await save();
        await shop.goto("/");
        const main = shop.getByRole("main");
        await expect(main.getByText(`Tekst z panelu ${code}.`)).toBeVisible();
        const photo = main.getByRole("img", { name: `Zdjęcie ${code}` });
        // The largest thing above the fold: asked for in the HTML, before any script.
        await expect(photo).toHaveAttribute("fetchpriority", "high");
        await expect(photo).toHaveAttribute("sizes", "(min-width: 768px) 50vw, 100vw");
        await expect(photo).not.toHaveAttribute("loading", "lazy");
        await expect
          .poll(() => photo.evaluate((image: HTMLImageElement) => image.naturalWidth))
          .toBeGreaterThan(0);
        for (const width of [1280, 360]) {
          await shop.setViewportSize({ width, height: 780 });
          await expectNoSidewaysScroll(shop, `the home page at ${width} px`);
          await page.setViewportSize({ width, height: 780 });
          await expectNoSidewaysScroll(page, `the form at ${width} px`);
        }
        await main.getByRole("link", { name: "Zobacz organizery" }).click();
        await expect(shop).toHaveURL(/\/kategoria\/organizery$/);
      });
    } finally {
      // The database is put back afterwards; this also refreshes the shop in the cache.
      await page.setViewportSize({ width: 1440, height: 1000 });
      await description.fill(before.description);
      await secondLabel.fill(before.label);
      await secondHref.fill(before.href);
      const removePhoto = page.getByRole("button", { name: "Usuń zdjęcie" });
      if (await removePhoto.isVisible()) await removePhoto.click();
      await save();
    }
    await shop.goto("/");
    await expect(shop.getByRole("main").getByText(before.description)).toBeVisible();
    await expect(shop.getByRole("img", { name: `Zdjęcie ${code}` })).toHaveCount(0);
  });
});

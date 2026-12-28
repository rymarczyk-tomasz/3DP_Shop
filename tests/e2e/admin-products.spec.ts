import { expect, test } from "@playwright/test";
import sharp from "sharp";
import { addProduct, runOnE2eDatabase, signedInAdmin } from "./admin";
import { expectNoSidewaysScroll } from "./page-checks";
import { resetAuthRateLimits } from "./rate-limits";

// Stage 11b-1: the product list and its one-click changes, checked in the shop right after. One
// test, because every admin needs a fresh account with 2FA. Runs in every project; the viewport
// is set here.

test.beforeEach(async () => {
  await resetAuthRateLimits();
});

test("admin finds a product and changes it from the list", async ({ page, context }) => {
  test.slow();
  await page.setViewportSize({ width: 1440, height: 900 });
  await signedInAdmin(page, "admin-products");
  const product = await addProduct();
  const shop = await context.newPage();
  const shopPath = `/produkt/${product.slug}`;
  const row = page.getByRole("row", { name: product.name });
  const notice = page.getByRole("status").filter({ hasText: product.name });

  try {
    await test.step("the search and the filters find it", async () => {
      await page
        .getByRole("navigation", { name: "Menu panelu" })
        .getByRole("link", { name: "Produkty" })
        .click();
      await expect(page).toHaveURL(/\/admin\/produkty$/);
      await page.getByRole("searchbox", { name: "Szukaj produktu" }).fill(product.sku);
      await page.getByRole("button", { name: "Szukaj", exact: true }).click();
      await expect(page).toHaveURL(/\?szukaj=E2E-/);
      await expect(row).toBeVisible();
      await expect(row).toContainText("50,00 zł");

      const category = page.getByLabel("Kategoria");
      await category.selectOption({ label: "Pistolety" });
      await expect(page.getByText("Żaden produkt nie pasuje do filtrów.")).toBeVisible();
      await page.goBack();
      await expect(row).toBeVisible();
      await expect(category).toHaveValue("");
    });

    await test.step("a photo uploaded in the panel reaches the shop through next/image", async () => {
      const photo = await sharp({
        create: { width: 800, height: 600, channels: 3, background: "#2288ee" },
      })
        .jpeg()
        .toBuffer();
      const media = await page.evaluate(async (base64) => {
        const body = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
        const response = await fetch("/api/admin/media?folder=products", { method: "POST", body });
        return { status: response.status, body: (await response.json()) as { url: string } };
      }, photo.toString("base64"));
      expect(media.status).toBe(201);
      await runOnE2eDatabase(
        `INSERT INTO "ProductImage" ("id", "productId", "url", "alt")
         VALUES ($1 || '-image', $1, $2, 'Zdjęcie testowe')`,
        [product.id, media.body.url],
      );
      await shop.goto(shopPath);
      const image = shop.getByRole("img", { name: "Zdjęcie testowe" });
      await expect(image).toHaveAttribute("src", /_next\/image\?url=%2Fmedia%2Fproducts/);
      await expect
        .poll(() => image.evaluate((element: HTMLImageElement) => element.naturalWidth))
        .toBeGreaterThan(0);
    });

    await test.step("made to order asks for the days once", async () => {
      await row.getByRole("button", { name: /^Gotowy: zmień dostępność/ }).click();
      const dialog = page.getByRole("dialog", { name: "Czas wysyłki" });
      await dialog.getByLabel("Wysyłka w ciągu (dni)").fill("7");
      await dialog.getByRole("button", { name: "Zapisz" }).click();
      await expect(dialog).toBeHidden();
      await row.getByRole("button", { name: /^Na zamówienie · 7 dni/ }).click();
      await row.getByRole("button", { name: /^Gotowy/ }).click();
      await expect(row.getByRole("button", { name: /^Na zamówienie · 7 dni/ })).toBeVisible();
      await shop.goto(shopPath);
      await expect(shop.getByText("Na zamówienie: wysyłka w 7 dni")).toBeVisible();
    });

    await test.step("a pause stops the sale at once", async () => {
      const pause = row.getByRole("switch", { name: /^Wstrzymana sprzedaż/ });
      await pause.click();
      await expect(pause).toBeChecked();
      await expect(notice).toHaveText(`Sprzedaż wstrzymana: ${product.name}.`);
      await shop.goto(shopPath);
      await expect(shop.getByRole("button", { name: "Dodaj do koszyka", exact: true })).toHaveCount(
        0,
      );
      await pause.click();
      await expect(pause).not.toBeChecked();
    });

    await test.step("a hidden product leaves the shop and comes back", async () => {
      const visible = row.getByRole("switch", { name: /^Widoczny/ });
      await visible.click();
      await expect(visible).not.toBeChecked();
      expect((await shop.goto(shopPath))?.status()).toBe(404);
      await visible.click();
      await expect(visible).toBeChecked();
      expect((await shop.goto(shopPath))?.status()).toBe(200);
    });

    await test.step("a deleted product can be brought back at once or from the filter", async () => {
      await row.getByRole("button", { name: `Usuń ${product.name}` }).click();
      await expect(row).toBeHidden();
      await expect(notice).toHaveText(`Usunięto: ${product.name}.`);
      await shop.goto(shopPath);
      await expect(shop).toHaveURL(/\/kategoria\/organizery$/);
      await page.getByRole("button", { name: "Cofnij" }).click();
      await expect(row).toBeVisible();

      await row.getByRole("button", { name: `Usuń ${product.name}` }).click();
      await page.getByLabel("Widoczność").selectOption({ label: "Usunięte" });
      await page.getByRole("button", { name: `Przywróć ${product.name}` }).click();
      await expect(notice).toHaveText(`Przywrócono: ${product.name}.`);
      await page.getByRole("link", { name: "Wyczyść filtry" }).click();
      await expect(page).toHaveURL(/\/admin\/produkty$/);
      expect((await shop.goto(shopPath))?.status()).toBe(200);
    });

    await test.step("at 360 px every control stays within reach", async () => {
      await page.goto(`/admin/produkty?szukaj=${product.sku}`);
      for (const width of [1280, 768, 360]) {
        await page.setViewportSize({ width, height: 780 });
        await expectNoSidewaysScroll(page, `the list at ${width} px`);
        await expect(row.getByRole("switch", { name: /^Widoczny/ })).toBeVisible();
      }
      await row.getByRole("switch", { name: /^Wstrzymana sprzedaż/ }).click();
      await expect(notice).toBeInViewport();
      await expectNoSidewaysScroll(page);
    });
  } finally {
    await product.remove();
  }
});

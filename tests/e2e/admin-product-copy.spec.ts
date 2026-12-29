import { expect, test } from "@playwright/test";
import { addProduct, addProductPhotos, removeProductOf, signedInAdmin } from "./admin";
import { expectNoSidewaysScroll, robotsOf } from "./page-checks";
import { resetAuthRateLimits } from "./rate-limits";

// Stage 14d: a copy of a product, seen in the preview before customers can see it. What is copied
// is tested in tests/integration/product-copy.test.ts. Runs in every project; the viewport is set
// here.

test.beforeEach(async () => {
  await resetAuthRateLimits();
});

test("admin copies a product and previews the draft", async ({ page, browser }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await signedInAdmin(page, "admin-product-copy");
  const source = await addProduct();
  await addProductPhotos(source.id, ["Uchwyt od przodu"]);

  try {
    await page.goto(`/admin/produkty/${source.id}`);
    await page.getByRole("button", { name: "Utwórz kopię" }).click();
    await expect(page).toHaveURL(/\/admin\/produkty\/(?!e2e-)[^/]+\?kopia=1$/);
    await expect(page.getByRole("status").filter({ hasText: "To jest kopia" })).toBeVisible();
    await expect(page.getByLabel("Nazwa produktu")).toHaveValue(`${source.name} (kopia)`);
    await expect(page.getByLabel("SKU")).toHaveValue(`${source.sku}-KOPIA`);
    await expect(page.getByLabel("Status")).toHaveValue("DRAFT");
    // Made again from the name the copy gets.
    await expect(page.getByLabel("Adres w sklepie")).toHaveValue("");

    const name = `Nowy wariant ${source.sku}`;
    await page.getByLabel("Nazwa produktu").fill(name);
    await expect(page.getByRole("button", { name: "Utwórz kopię" })).toBeDisabled();
    await page.getByRole("button", { name: "Zapisz zmiany" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Zapisano zmiany." })).toBeVisible();
    const slug = await page.getByLabel("Adres w sklepie").inputValue();
    expect(slug).toMatch(/^nowy-wariant-/);

    const opening = page.waitForEvent("popup");
    await page.getByRole("link", { name: /^Podgląd \(/ }).click();
    const preview = await opening;
    await expect(preview).toHaveURL(/\/admin\/produkty\/[^/]+\/podglad$/);

    await test.step("the preview looks like the shop, without a way to buy", async () => {
      await expect(preview.getByRole("heading", { level: 1, name })).toBeVisible();
      await expect(preview.getByRole("main").getByText("50,00 zł").first()).toBeVisible();
      await expect(preview.getByRole("img", { name: "Uchwyt od przodu" }).first()).toBeVisible();
      await expect(preview.getByRole("contentinfo")).toBeVisible();
      await expect(preview.getByText(/Widzi go tylko administrator/)).toBeVisible();
      await expect(preview.getByRole("button", { name: /Dodaj do koszyka/ })).toHaveCount(0);
      await expect(robotsOf(preview)).toHaveAttribute("content", /noindex/);
      const response = await preview.reload();
      expect(response?.headers()["cache-control"]).toContain("no-store");
      expect(response?.headers()["x-robots-tag"]).toBe("noindex, nofollow");
      for (const width of [1280, 360]) {
        await preview.setViewportSize({ width, height: 780 });
        await expectNoSidewaysScroll(preview, `the preview at ${width} px`);
      }
    });

    await test.step("nobody else can open it", async () => {
      const stranger = await browser.newPage();
      expect((await stranger.goto(`/produkt/${slug}`))?.status()).toBe(404);
      await stranger.goto(preview.url());
      await expect(stranger).toHaveURL(/\/logowanie/);
      await stranger.close();
    });

    await preview.getByRole("link", { name: "Wróć do edycji" }).click();
    await expect(preview.getByRole("heading", { level: 1, name: "Edytuj produkt" })).toBeVisible();
    await preview.close();
  } finally {
    if (!page.url().includes(source.id)) await removeProductOf(page);
    await source.remove();
  }
});

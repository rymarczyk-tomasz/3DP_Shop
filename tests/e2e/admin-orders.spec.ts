import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { addWideOrders, signedInAdmin, wideItemName } from "./admin";
import { resetAuthRateLimits } from "./rate-limits";

// Stage 10b-1: finding and reading orders in the panel. One test, because every admin needs a
// fresh account with 2FA. Runs in every project; the viewport is set here.

test.beforeEach(async () => {
  await resetAuthRateLimits();
});

test("admin finds an order, reads it, keeps a note and exports the list", async ({ page }) => {
  test.slow();
  await page.setViewportSize({ width: 1440, height: 900 });
  await signedInAdmin(page, "admin-orders");
  const orders = await addWideOrders();
  const number = orders.numbers[2]!;
  const noSidewaysScroll = () =>
    page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    );

  try {
    await test.step("a tab lists the orders of one status", async () => {
      await page
        .getByRole("navigation", { name: "Menu panelu" })
        .getByRole("link", { name: "Zamówienia" })
        .click();
      await expect(page).toHaveURL(/\/admin\/zamowienia$/);
      const tabs = page.getByRole("navigation", { name: "Status zamówień" });
      await tabs.getByRole("link", { name: /^Oczekuje na płatność/ }).click();
      await expect(page).toHaveURL(/\?status=oczekujace$/);
      await expect(tabs.getByRole("link", { name: /^Oczekuje na płatność/ })).toHaveAttribute(
        "aria-current",
        "page",
      );
      await expect(page.getByRole("link", { name: `Otwórz zamówienie ${number}` })).toBeVisible();
    });

    await test.step("the search finds orders by e-mail and keeps the phrase out of the address", async () => {
      await page.getByRole("searchbox", { name: "Szukaj zamówienia" }).fill(orders.email);
      await page.getByRole("button", { name: "Szukaj", exact: true }).click();
      await expect(page.getByText(`Znaleziono: ${orders.numbers.length}`)).toBeVisible();
      expect(page.url()).not.toContain("wide");
    });

    await test.step("the order opens next to the list", async () => {
      await page.getByRole("link", { name: `Otwórz zamówienie ${number}` }).click();
      await expect(page).toHaveURL(new RegExp(`/admin/zamowienia/${number}$`));
      await expect(
        page.getByRole("heading", { level: 1, name: `Zamówienie #${number}` }),
      ).toBeVisible();
      await expect(page.getByRole("link", { name: orders.email })).toBeVisible();
      await expect(page.getByRole("navigation", { name: "Status zamówień" })).toBeVisible();
      expect(await noSidewaysScroll()).toBe(true);
    });

    await test.step("a note is saved and shows in the history", async () => {
      await page.getByLabel("Notatka wewnętrzna").fill("Spakować osobno");
      await page.getByRole("button", { name: "Zapisz notatkę" }).click();
      await expect(page.getByText("Notatka zapisana.")).toBeVisible();
      await expect(page.getByText("Notatka zmieniona")).toBeVisible();
      await page.reload();
      await expect(page.getByLabel("Notatka wewnętrzna")).toHaveValue("Spakować osobno");
    });

    await test.step("the list downloads as a CSV file", async () => {
      const download = page.waitForEvent("download");
      await page.getByRole("button", { name: "Eksport CSV" }).click();
      const file = await download;
      expect(file.suggestedFilename()).toMatch(/^zamowienia-\d{4}-\d{2}-\d{2}\.csv$/);
      expect(await readFile(await file.path(), "utf8")).toContain(orders.email);
    });

    await test.step("at 360 px the list and the order fit without scrolling sideways", async () => {
      await page.setViewportSize({ width: 360, height: 780 });
      await expect(page.getByRole("navigation", { name: "Status zamówień" })).toBeHidden();
      await expect(page.getByText(wideItemName)).toBeVisible();
      expect(await noSidewaysScroll()).toBe(true);
      await page.getByRole("link", { name: "Wszystkie zamówienia" }).click();
      await expect(page.getByRole("link", { name: `Otwórz zamówienie ${number}` })).toBeVisible();
      expect(await noSidewaysScroll()).toBe(true);
    });

    await test.step("an unknown order is not found", async () => {
      const response = await page.goto("/admin/zamowienia/2147483647");
      expect(response?.status()).toBe(404);
    });
  } finally {
    await orders.remove();
  }
});

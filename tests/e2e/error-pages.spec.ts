import { expect, test } from "@playwright/test";
import { expectNoSidewaysScroll } from "./page-checks";

test("a missing page has the menu, the search and the categories", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  for (const path of ["/nie-ma-takiej-strony", "/produkt/nie-ma", "/kategoria/nie-ma/2"]) {
    const response = await page.goto(path);
    expect(response?.status(), path).toBe(404);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Nie znaleziono strony");
    await expect(page.getByRole("contentinfo")).toBeVisible();
    await expect(page.locator('head meta[name="robots"]').first()).toHaveAttribute(
      "content",
      /noindex/,
    );
    await expectNoSidewaysScroll(page, path);
  }
  const main = page.getByRole("main");
  await expect(main.getByRole("link", { name: "Organizery" })).toBeVisible();
  await main.getByRole("searchbox").fill("uchwyt");
  await main.getByRole("button", { name: "Szukaj" }).click();
  await expect(page).toHaveURL(/\/szukaj\?q=uchwyt$/);
});

test("an order link that does not work leads home", async ({ page }) => {
  expect((await page.goto("/zamowienie/nie-ma"))?.status()).toBe(404);
  await expect(page.getByRole("link", { name: "Znajdź zamówienie" })).toBeVisible();
  await expect(page.getByRole("banner")).toHaveCount(1);
  await expect(page.getByRole("main")).toHaveCount(1);
  await page.getByRole("link", { name: "Strona główna", exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
});

test("a failure says nothing about its cause and can be tried again", async ({ page }) => {
  expect((await page.goto("/dev/ui/blad"))?.status()).toBe(500);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Coś poszło nie tak");
  await expect(page.locator("body")).not.toContainText("Preview of the error page");
  await expect(page.getByText(/Numer błędu: \w+/)).toBeVisible();
  const again = page.waitForRequest((request) => request.url().includes("/dev/ui/blad"));
  await page.getByRole("button", { name: "Spróbuj ponownie" }).click();
  await again;
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Coś poszło nie tak");
  await expect(page.getByRole("link", { name: "Strona główna", exact: true })).toBeVisible();
});

test("the browser gets an icon and a picture to share", async ({ page, request }) => {
  await page.goto("/");
  const icon = await page.locator('head link[rel="icon"]').first().getAttribute("href");
  expect((await request.get(icon!)).headers()["content-type"]).toMatch(/^image\//);
  const image = await page.locator('head meta[property="og:image"]').getAttribute("content");
  const shared = await request.get(new URL(image!).pathname);
  expect(shared.headers()["content-type"]).toBe("image/png");
});

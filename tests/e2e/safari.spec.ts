import { expect, test, type Page } from "@playwright/test";

async function horizontalOverflow(page: Page) {
  return page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
}

test.describe("page head", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
  });

  test("allows zooming and extends under the notch", async ({ page }) => {
    const viewport = await page.locator('meta[name="viewport"]').getAttribute("content");

    expect(viewport).toContain("viewport-fit=cover");
    expect(viewport).not.toMatch(/maximum-scale|user-scalable/);
  });

  test("has a theme-color for each colour scheme", async ({ page }) => {
    await expect(
      page.locator('meta[name="theme-color"][media="(prefers-color-scheme: light)"]'),
    ).toHaveCount(1);
    await expect(
      page.locator('meta[name="theme-color"][media="(prefers-color-scheme: dark)"]'),
    ).toHaveCount(1);
  });

  test("turns off phone number detection", async ({ page }) => {
    await expect(page.locator('meta[name="format-detection"]')).toHaveAttribute(
      "content",
      "telephone=no",
    );
  });

  test("links an apple-touch-icon that exists", async ({ page, request }) => {
    const href = await page.locator('link[rel="apple-touch-icon"]').getAttribute("href");
    expect(href).toBeTruthy();

    const response = await request.get(href ?? "");
    expect(response.ok()).toBe(true);
    expect(response.headers()["content-type"]).toBe("image/png");
  });
});

test.describe("component preview", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/dev/ui");
  });

  test("is hidden from search engines", async ({ page }) => {
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  });

  test("keeps form fields at 16 px or more", async ({ page }) => {
    const fields = page.locator(
      'input:not([type="checkbox"]):not([type="radio"]):not([type="hidden"]), textarea, select',
    );
    expect(await fields.count()).toBeGreaterThan(0);

    for (const field of await fields.all()) {
      const fontSize = await field.evaluate((element) =>
        Number.parseFloat(getComputedStyle(element).fontSize),
      );
      expect(fontSize).toBeGreaterThanOrEqual(16);
    }
  });

  test("does not zoom when a field is tapped", async ({ page, hasTouch }) => {
    test.skip(!hasTouch, "needs a touch device");

    await page.getByLabel("E-mail").tap();
    await expect(page.getByLabel("E-mail")).toBeFocused();

    expect(await page.evaluate(() => window.visualViewport?.scale)).toBe(1);
  });

  test("does not scroll sideways at 360 px", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });

    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  });
});

test.describe("shop header", () => {
  test("fits at the smallest desktop layout", async ({ page, isMobile }) => {
    test.skip(isMobile, "the desktop layout never appears on phones");

    await page.setViewportSize({ width: 1280, height: 768 });
    await page.goto("/");

    await expect(page.getByRole("link", { name: "Na zamówienie" })).toBeVisible();
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  });

  test("moves search and login into the menu on phones", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");

    const header = page.getByRole("banner");
    await expect(header.getByRole("button", { name: "Otwórz menu" })).toBeVisible();
    await expect(header.getByRole("link", { name: "Szukaj" })).toHaveCount(0);
    await expect(header.getByRole("link", { name: "Zaloguj się" })).toHaveCount(0);
  });

  test("keeps touch targets at 44 px or more", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");

    const targets = page.locator("header a:visible, header button:visible");
    expect(await targets.count()).toBeGreaterThan(0);

    for (const target of await targets.all()) {
      const box = await target.boundingBox();
      expect(box?.height).toBeGreaterThanOrEqual(44);
      expect(box?.width).toBeGreaterThanOrEqual(44);
    }
  });
});

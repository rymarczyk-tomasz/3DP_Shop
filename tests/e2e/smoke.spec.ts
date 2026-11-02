import { expect, test } from "@playwright/test";

test.describe("application skeleton", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
  });

  test("renders the Polish home page", async ({ page }) => {
    await expect(page).toHaveTitle("3DP – działa");
    await expect(page.locator("html")).toHaveAttribute("lang", "pl");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("3DP – działa");
  });

  test("applies theme tokens in both themes", async ({ page }) => {
    await expect(page.getByTestId("theme-light")).toHaveCSS(
      "background-color",
      "rgb(255, 255, 255)",
    );
    await expect(page.getByTestId("theme-light")).toHaveCSS("color", "rgb(20, 23, 28)");
    await expect(page.getByTestId("theme-dark")).toHaveCSS("background-color", "rgb(24, 27, 32)");
    await expect(page.getByTestId("theme-dark")).toHaveCSS("color", "rgb(232, 234, 237)");
  });

  test("loads the display font and the body font", async ({ page }) => {
    await expect(page.getByRole("heading", { level: 1 })).toHaveCSS(
      "font-family",
      /Barlow[_ ]Condensed/i,
    );
    await expect(page.locator("body")).toHaveCSS("font-family", /Barlow/i);
  });

  test("does not scroll sideways at 360 px", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });
});

import { expect, test } from "@playwright/test";

const lightBackground = "rgb(243, 244, 246)";
const darkBackground = "rgb(14, 16, 19)";

test.describe("themes", () => {
  test("follows the system preference", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto("/");

    await expect(page.locator("html")).toHaveClass(/\bdark\b/);
    await expect(page.locator("body")).toHaveCSS("background-color", darkBackground);
  });

  test("applies the theme before the page first paints", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await page.addInitScript(() => {
      document.addEventListener("DOMContentLoaded", () => {
        sessionStorage.setItem("class-on-load", document.documentElement.className);
      });
    });
    await page.goto("/");

    const classOnLoad = await page.evaluate(() => sessionStorage.getItem("class-on-load"));
    expect(classOnLoad).toMatch(/\bdark\b/);
  });

  test("switches with the toggle and remembers the choice", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto("/");
    await expect(page.locator("body")).toHaveCSS("background-color", lightBackground);

    await page.getByRole("button", { name: "Włącz ciemny motyw" }).click();
    await expect(page.locator("body")).toHaveCSS("background-color", darkBackground);
    await expect(page.getByRole("button", { name: "Włącz jasny motyw" })).toBeVisible();

    await page.reload();
    await expect(page.locator("body")).toHaveCSS("background-color", darkBackground);
  });

  test("shows the logo version that matches the theme", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto("/");
    const darkLogo = page.locator('header img[src*="logo-3dp-ciemne"]');
    const lightLogo = page.locator('header img[src*="logo-3dp-jasne"]');
    await expect(darkLogo).toBeVisible();
    await expect(lightLogo).toBeHidden();

    await page.getByRole("button", { name: "Włącz ciemny motyw" }).click();
    await expect(lightLogo).toBeVisible();
    await expect(darkLogo).toBeHidden();
  });

  test("keeps theme-color in step with the toggle", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto("/");
    const themeColors = page.locator('meta[name="theme-color"]');
    await expect(themeColors).toHaveCount(2);

    await page.getByRole("button", { name: "Włącz ciemny motyw" }).click();
    await expect(themeColors.first()).toHaveAttribute("content", "#0e1013");
    await expect(themeColors.last()).toHaveAttribute("content", "#0e1013");
  });

  test("hydrates without errors", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto("/");
    await page.getByRole("button", { name: "Włącz ciemny motyw" }).click();

    expect(errors).toEqual([]);
  });
});

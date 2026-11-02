import { expect, test, type Page } from "@playwright/test";

test.use({ viewport: { width: 390, height: 844 } });

function menuTrigger(page: Page) {
  return page.getByRole("button", { name: "Otwórz menu" });
}

test.describe("mobile menu", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
  });

  test("works from the keyboard", async ({ page }) => {
    await menuTrigger(page).focus();
    await page.keyboard.press("Enter");

    const drawer = page.getByRole("dialog", { name: "Menu" });
    await expect(drawer).toBeVisible();
    await expect(drawer.getByRole("link", { name: "Pistolety" })).toBeVisible();
    await expect
      .poll(() =>
        page.evaluate(() =>
          document.querySelector('[role="dialog"]')?.contains(document.activeElement),
        ),
      )
      .toBe(true);

    await page.keyboard.press("Escape");
    await expect(drawer).toBeHidden();
    await expect(menuTrigger(page)).toBeFocused();
  });

  test("works with touch and locks background scrolling", async ({ page, hasTouch }) => {
    test.skip(!hasTouch, "needs a touch device");

    await menuTrigger(page).tap();
    const drawer = page.getByRole("dialog", { name: "Menu" });
    await expect(drawer).toBeVisible();
    await expect(page.locator("body")).toHaveAttribute("data-scroll-locked", /.*/);
    await expect(page.locator("body")).toHaveCSS("overflow", "hidden");

    await drawer.getByRole("button", { name: "Zamknij" }).tap();
    await expect(drawer).toBeHidden();
    await expect(page.locator("body")).not.toHaveAttribute("data-scroll-locked", /.*/);
  });

  test("closes after choosing a link", async ({ page }) => {
    await menuTrigger(page).click();
    const drawer = page.getByRole("dialog", { name: "Menu" });
    await drawer.getByRole("link", { name: "Na zamówienie" }).click();

    await expect(drawer).toBeHidden();
    await expect(page).toHaveURL(/\/na-zamowienie$/);
  });
});

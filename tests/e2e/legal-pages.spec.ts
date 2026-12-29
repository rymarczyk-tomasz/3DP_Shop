import { expect, test } from "@playwright/test";
import { expectNoSidewaysScroll } from "./page-checks";

const pages = [
  "/regulamin",
  "/polityka-prywatnosci",
  "/polityka-cookies",
  "/zwroty",
  "/dostawa-i-platnosci",
  "/kontakt",
  "/formularz-odstapienia",
  "/odstap-od-umowy",
  "/znajdz-zamowienie",
  "/newsletter",
];

test("legal pages show no empty places and link to each other", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  for (const path of pages) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByRole("main")).not.toContainText(/\[|TODO/);
    await expectNoSidewaysScroll(page, path);
  }
  await page.goto("/");
  await page.getByRole("contentinfo").getByRole("link", { name: "Polityka cookies" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Polityka cookies");
  await expect(page.getByRole("main")).toContainText("__Host-cart");
});

test("the withdrawal form prints alone and in the light theme", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/zwroty");
  await page.getByRole("link", { name: /Wzór formularza odstąpienia/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Formularz odstąpienia od umowy",
  );
  await expect(page.getByRole("button", { name: "Drukuj" })).toBeVisible();

  await page.emulateMedia({ colorScheme: "dark", media: "print" });
  await expect(page.getByRole("button", { name: "Drukuj" })).toBeHidden();
  await expect(page.getByRole("contentinfo")).toBeHidden();
  await expect(page.locator("header")).toBeHidden();
  await expect(page.getByRole("heading", { level: 1 })).toHaveCSS("color", "rgb(20, 23, 28)");
});

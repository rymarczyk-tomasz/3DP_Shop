import "dotenv/config";
import { expect, type Page, test } from "@playwright/test";
import { signedInCustomer } from "./accounts";
import { resetAuthRateLimits } from "./rate-limits";

// No page may be wider than the phone (CLAUDE.md: every screen works from 360 px). Strips that
// scroll inside themselves, such as the account pills, must not widen the page.

const product = "/produkt/uchwyt-magnetyczny-na-pistolet-2-magazynki";

test.beforeEach(async () => {
  await resetAuthRateLimits();
});

async function expectNoHorizontalScroll(page: Page, path: string) {
  const { scrollWidth, innerWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(scrollWidth, `${path} is wider than the screen`).toBeLessThanOrEqual(innerWidth);
}

for (const width of [360, 375]) {
  test(`fits ${width} px without horizontal scrolling`, async ({ page, isMobile }) => {
    test.skip(!isMobile, "phone widths only");
    await page.setViewportSize({ width, height: 780 });
    await signedInCustomer(page, `width${width}`);

    // A saved address gives the account pages their longest content.
    await page.goto("/konto/adresy");
    await page.getByRole("button", { name: "Dodaj adres" }).click();
    const dialog = page.getByRole("dialog", { name: "Dodaj adres" });
    await dialog.getByLabel("Nazwa adresu (opcjonalnie)").fill("Dom");
    await dialog.getByLabel("Imię i nazwisko").fill("Konstanty Wielkopolski-Brzęczyszczykiewicz");
    await dialog.getByLabel("Ulica i numer").fill("ul. Generała Władysława Andersa 128/64");
    await dialog.getByLabel("Kod pocztowy").fill("00-001");
    await dialog.getByLabel("Miejscowość").fill("Warszawa");
    await dialog.getByRole("button", { name: "Zapisz" }).click();
    await expect(dialog).toBeHidden();
    // The list refreshes after saving; WebKit would cut that refresh off with the next goto.
    await expect(
      page.getByText("ul. Generała Władysława Andersa 128/64, 00-001 Warszawa"),
    ).toBeVisible();

    await page.goto(product);
    await page.getByRole("button", { name: "Dodaj do koszyka", exact: true }).click();
    await expect(page.getByText(/Dodano do koszyka/)).toBeVisible();

    // The account menu wraps into rows: every item fully on screen, nothing to scroll.
    await page.goto("/konto");
    const menu = page.getByRole("navigation", { name: "Moje konto" });
    for (const name of ["Zamówienia", "Adresy", "Dane", "Zwroty", "Ustawienia"]) {
      const link = menu.getByRole("link", { name, exact: true });
      await expect(link).toBeInViewport({ ratio: 1 });
      expect((await link.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    }
    const list = menu.getByRole("list");
    expect(await list.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);

    for (const path of [
      "/konto",
      "/konto/adresy",
      "/konto/dane",
      "/konto/zwroty",
      "/konto/ustawienia",
      "/",
      "/koszyk",
      "/kasa",
      product,
    ]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expectNoHorizontalScroll(page, path);
    }
  });
}

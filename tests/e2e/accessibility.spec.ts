import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { signedInCustomer } from "./accounts";
import { addDeliveredOrder, addProduct, addWideOrders, signedInAdmin } from "./admin";
import { acceptAndOrder, chooseLocker, fillContact, orderPage } from "./checkout-steps";
import { resetAuthRateLimits } from "./rate-limits";

// WCAG 2.1 AA as far as a tool can check it, on the main pages and in both themes. Keyboard and
// screen reader behaviour is in the suites of the features.

const product = "/produkt/uchwyt-magnetyczny-na-pistolet-2-magazynki";

test.beforeEach(async ({ page }) => {
  await resetAuthRateLimits();
  // No colour halfway through a transition.
  await page.emulateMedia({ reducedMotion: "reduce" });
});

async function expectAccessible(page: Page, name: string) {
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    await expect(page.locator("html")).toHaveClass(new RegExp(`\\b${colorScheme}\\b`));
    const { violations } = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    const found = violations.map(({ id, nodes }) => ({
      id,
      nodes: nodes.map(({ target, failureSummary }) => `${target.join(" ")}: ${failureSummary}`),
    }));
    expect.soft(found, `${name}, ${colorScheme}`).toEqual([]);
  }
}

async function check(page: Page, paths: readonly string[]) {
  for (const path of paths) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
    await expectAccessible(page, path);
  }
}

test("shop", async ({ page }) => {
  test.setTimeout(180_000);
  await check(page, [
    "/",
    "/sklep",
    "/kategoria/organizery",
    product,
    "/szukaj?q=uchwyt",
    "/na-zamowienie",
    "/zwroty",
    "/polityka-cookies",
    "/formularz-odstapienia",
    "/kontakt",
    "/nie-ma-takiej-strony",
    "/dev/ui/blad",
    "/koszyk",
    "/logowanie",
    "/rejestracja",
    "/reset-hasla",
  ]);
});

test("menu on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto("/");
  await page.getByRole("button", { name: "Otwórz menu" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expectAccessible(page, "menu");
});

test("cart, checkout and order", async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto(product);
  await page.getByRole("button", { name: "Dodaj do koszyka", exact: true }).click();
  await expect(page.getByText(/Dodano do koszyka/)).toBeVisible();
  await check(page, ["/koszyk", "/kasa"]);

  // With the messages of an empty form.
  await page.getByRole("button", { name: "Zamawiam i płacę" }).filter({ visible: true }).click();
  await expect(page.getByLabel("Imię i nazwisko")).toHaveAttribute("aria-invalid", "true");
  await page.getByRole("switch", { name: /fakturę VAT/ }).check();
  await expectAccessible(page, "checkout errors");
  await page.getByRole("switch", { name: /fakturę VAT/ }).uncheck();

  await fillContact(page);
  await chooseLocker(page);
  await page.getByRole("radio", { name: /Przelew tradycyjny/ }).check();
  await acceptAndOrder(page);
  await expect(page).toHaveURL(orderPage);
  await expectAccessible(page, "order");
});

test("account", async ({ page }) => {
  test.setTimeout(120_000);
  await signedInCustomer(page, "axe");
  await check(page, [
    "/konto",
    "/konto/adresy",
    "/konto/dane",
    "/konto/zwroty",
    "/konto/ustawienia",
  ]);
  await page.goto("/konto/adresy");
  await page.getByRole("button", { name: "Dodaj adres" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expectAccessible(page, "address dialog");
});

test("panel", async ({ page, isMobile }) => {
  test.skip(isMobile, "sets both window sizes itself, so the desktop projects cover it");
  test.setTimeout(300_000);
  const [order, wide, added] = [
    await addDeliveredOrder(),
    await addWideOrders(),
    await addProduct(),
  ];
  try {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await signedInAdmin(page, "admin-axe");
    await check(page, [
      "/admin",
      "/admin/zamowienia",
      `/admin/zamowienia/${order.number}`,
      "/admin/zwroty",
      `/admin/zwroty/${order.returnNumber}`,
      "/admin/produkty",
      `/admin/produkty/${added.id}`,
      "/admin/kategorie",
      "/admin/kategorie/nowa",
      "/admin/promocje",
      "/admin/promocje/kody/nowy",
      "/admin/promocje/automatyczne/nowa",
      "/admin/promocje/automatyczne/nowy-zestaw",
      "/admin/klienci",
      `/admin/klienci/zamowienie/${order.number}`,
      "/admin/zapytania",
      "/admin/wysylka",
      "/admin/wysylka/nadawca",
      "/admin/raporty",
      "/admin/ustawienia",
      "/admin/ustawienia/przelewy",
      "/admin/ustawienia/email",
      "/admin/ustawienia/dokumenty/regulamin",
    ]);
    // The tables turn into cards, and the menu into a drawer.
    await page.setViewportSize({ width: 390, height: 800 });
    await check(page, ["/admin", "/admin/zamowienia", "/admin/produkty", "/admin/kategorie"]);
  } finally {
    await Promise.all([order.remove(), wide.remove(), added.remove()]);
  }
});

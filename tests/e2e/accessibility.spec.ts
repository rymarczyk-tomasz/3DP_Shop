import { expect, type Page, test } from "@playwright/test";
import { signedInCustomer } from "./accounts";
import {
  addDeliveredOrder,
  addProduct,
  addTransferOrder,
  addWideOrders,
  runOnE2eDatabase,
  signedInAdmin,
} from "./admin";
import { acceptAndOrder, chooseLocker, fillContact, orderPage } from "./checkout-steps";
import { expectAccessible } from "./page-checks";
import { resetAuthRateLimits } from "./rate-limits";

// expectAccessible() on the main pages and in both themes. Keyboard and
// screen reader behaviour is in the suites of the features.

const product = "/produkt/uchwyt-magnetyczny-na-pistolet-2-magazynki";

test.beforeEach(async ({ page }) => {
  await resetAuthRateLimits();
  // No colour halfway through a transition.
  await page.emulateMedia({ reducedMotion: "reduce" });
});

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
    "/poradnik",
    "/zwroty",
    "/polityka-cookies",
    "/formularz-odstapienia",
    "/odstap-od-umowy",
    "/znajdz-zamowienie",
    "/newsletter",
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
  const [order, packed, wide, added] = [
    await addDeliveredOrder(),
    await addTransferOrder(),
    await addWideOrders(),
    await addProduct(),
  ];
  try {
    await runOnE2eDatabase(`UPDATE "Order" SET "status" = 'PAID' WHERE "id" = $1`, [packed.id]);
    await page.setViewportSize({ width: 1440, height: 1000 });
    await signedInAdmin(page, "admin-axe");
    await check(page, [
      "/admin",
      "/admin/zamowienia",
      `/admin/zamowienia/${order.number}`,
      `/admin/zamowienia/${packed.number}/dane`,
      `/admin/zamowienia/${packed.number}/do-paczki`,
      "/admin/zwroty",
      `/admin/zwroty/${order.returnNumber}`,
      "/admin/produkty",
      `/admin/produkty/${added.id}`,
      `/admin/produkty/${added.id}/podglad`,
      "/admin/kategorie",
      "/admin/kategorie/nowa",
      "/admin/poradnik",
      "/admin/poradnik/nowy",
      "/admin/promocje",
      "/admin/promocje/kody/nowy",
      "/admin/promocje/automatyczne/nowa",
      "/admin/promocje/automatyczne/nowy-zestaw",
      "/admin/klienci",
      `/admin/klienci/zamowienie/${order.number}`,
      "/admin/newsletter",
      "/admin/zapytania",
      "/admin/opinie",
      "/admin/wysylka",
      "/admin/wysylka/nadawca",
      "/admin/raporty",
      "/admin/ustawienia",
      "/admin/ustawienia/strona-glowna",
      "/admin/ustawienia/tryb-serwisowy",
      "/admin/ustawienia/opinie",
      "/admin/ustawienia/przelewy",
      "/admin/ustawienia/email",
      "/admin/ustawienia/dokumenty/regulamin",
    ]);
    // The tables turn into cards, and the menu into a drawer.
    await page.setViewportSize({ width: 390, height: 800 });
    await check(page, [
      "/admin",
      "/admin/zamowienia",
      "/admin/produkty",
      "/admin/kategorie",
      "/admin/poradnik",
    ]);
  } finally {
    await Promise.all([order.remove(), packed.remove(), wide.remove(), added.remove()]);
  }
});

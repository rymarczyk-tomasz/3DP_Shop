import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { addProduct, removeOrdersOf, removePromotions, signedInAdmin } from "./admin";
import { acceptAndOrder, chooseLocker, fillContact, orderPage } from "./checkout-steps";
import { expectNoSidewaysScroll } from "./page-checks";
import { resetAuthRateLimits } from "./rate-limits";

// Stage 12a: a discount code, a scheduled sale and a bundle from the panel, then a purchase that
// uses them. One test, because every admin needs a fresh account with 2FA. Everything is limited
// to products of its own, so other specs see the usual prices. Runs in every project; the viewport
// is set here.

test.beforeEach(async () => {
  await resetAuthRateLimits();
});

const saved = async (page: Page) => {
  await page.getByRole("button", { name: "Zapisz zmiany" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Zapisano zmiany." })).toBeVisible();
};

test("admin runs promotions and a customer buys with them", async ({ page, context }) => {
  test.setTimeout(240_000);
  await page.setViewportSize({ width: 1440, height: 1000 });
  const products = [];
  const tag = randomUUID().slice(0, 8).toUpperCase();
  const code = `KOD-${tag}`;
  const saleName = `Wyprzedaż ${tag}`;
  const bundleName = `Zestaw ${tag}`;
  const customerEmail = `promocje.${tag.toLowerCase()}@example.com`;
  const notice = (text: string | RegExp) => page.getByRole("status").filter({ hasText: text });
  const row = (name: string) => page.getByRole("row", { name });

  try {
    // 50 zł each: two for a bundle, one for the code, one on sale.
    for (let index = 0; index < 4; index += 1) products.push(await addProduct());
    const [first, second, single, onSale] = products as [
      (typeof products)[0],
      (typeof products)[0],
      (typeof products)[0],
      (typeof products)[0],
    ];
    await signedInAdmin(page, "admin-promotions");
    const shop = await context.newPage();
    const chooseProduct = async (name: string) => {
      await page.getByRole("radio", { name: "Wybrane kategorie i produkty" }).check();
      await page.getByLabel("Szukaj produktu").fill(name);
      await page.getByRole("checkbox", { name }).check();
    };

    await test.step("a new code says what is wrong and is saved in capitals", async () => {
      await page
        .getByRole("navigation", { name: "Menu panelu" })
        .getByRole("link", { name: "Promocje i kody" })
        .click();
      await expect(page).toHaveURL(/\/admin\/promocje$/);
      await expect(page.getByText(/Darmowa dostawa działa od/)).toBeVisible();
      await expect(row("WITAJ10")).toBeVisible();
      await page.getByRole("link", { name: "Nowy kod" }).click();
      await expect(page).toHaveURL(/\/admin\/promocje\/kody\/nowy$/);
      // The first press of the button counts: no message appears, and moves it, before the click.
      await page.getByLabel("Kod", { exact: true }).focus();
      await page.getByRole("button", { name: "Dodaj kod" }).hover();
      await page.mouse.down();
      await expect(page.getByLabel("Kod", { exact: true })).toBeFocused();
      await expect(page.getByText(/^Od 2 do 32 znaków/)).toBeHidden();
      await page.mouse.up();
      await expect(page.getByText(/^Od 2 do 32 znaków/)).toBeVisible();
      await expect(page.getByLabel("Kod", { exact: true })).toBeFocused();

      await page.getByLabel("Kod", { exact: true }).fill(code.toLowerCase());
      await page.getByRole("radio", { name: "Wybrane kategorie i produkty" }).check();
      await page.getByLabel("Rabat (%)").fill("15");
      await page.getByRole("button", { name: "Dodaj kod" }).click();
      await expect(
        page.getByText("Zaznacz co najmniej jedną kategorię albo produkt."),
      ).toBeVisible();
      await chooseProduct(single.name);
      // Another kind of discount keeps the choice.
      await page.getByRole("radio", { name: "Kwota" }).check();
      await expect(page.getByRole("checkbox", { name: single.name })).toBeChecked();
      await page.getByRole("radio", { name: "Procent" }).check();
      await page.getByLabel("Limit użyć łącznie").fill("1");
      await page.getByRole("button", { name: "Dodaj kod" }).click();
      await expect(notice("Dodano kod.")).toBeVisible();
      await expect(page.getByLabel("Kod", { exact: true })).toHaveValue(code);
      await expect(page.getByRole("checkbox", { name: single.name })).toBeChecked();
    });

    await test.step("a form opened earlier in another tab does not overwrite a save", async () => {
      const tab = await context.newPage();
      await tab.goto(page.url());
      await tab.getByLabel("Limit użyć łącznie").fill("9");
      await page.getByLabel("Minimalna wartość koszyka (zł)").fill("100");
      await saved(page);
      await tab.getByRole("button", { name: "Zapisz zmiany" }).click();
      await expect(tab.getByRole("alert").filter({ hasText: "w innej karcie" })).toBeVisible();
      await tab.close();
    });

    const expectFormToFit = async (name: string) => {
      for (const width of [1280, 768, 360]) {
        await page.setViewportSize({ width, height: 780 });
        await expectNoSidewaysScroll(page, `${name} at ${width} px`);
        await expect(page.getByRole("button", { name: "Zapisz zmiany" })).toBeInViewport();
      }
      await page.setViewportSize({ width: 1440, height: 1000 });
    };
    await expectFormToFit("the code form");

    await test.step("a sale lowers the price in the shop at once", async () => {
      await page.goto("/admin/promocje");
      await page.getByRole("link", { name: "Nowa promocja" }).click();
      await page.getByLabel("Nazwa", { exact: true }).fill(saleName);
      await page.getByLabel("Obniżka cen (%)").fill("20");
      await chooseProduct(onSale.name);
      await page.getByRole("button", { name: "Dodaj promocję" }).click();
      await expect(notice("Dodano promocję.")).toBeVisible();
      await shop.goto(`/produkt/${onSale.slug}`);
      await expect(shop.getByText("40,00 zł").first()).toBeVisible();
      await expect(shop.getByText(/Najniższa cena z 30 dni przed obniżką/).first()).toContainText(
        "50,00 zł",
      );
      await expectFormToFit("the sale form");
    });

    await test.step("a bundle is put together from products", async () => {
      await page.goto("/admin/promocje");
      await page.getByRole("link", { name: "Nowy zestaw" }).click();
      await page.getByLabel("Nazwa", { exact: true }).fill(bundleName);
      await page.getByLabel("Rabat na zestaw (%)").fill("15");
      await page.getByLabel("Pozycja 1", { exact: true }).selectOption({ label: first.name });
      await page.getByRole("button", { name: "Dodaj zestaw" }).click();
      await expect(page.getByText("Wybierz produkt albo kategorię.")).toBeVisible();
      await page.getByRole("button", { name: "Dodaj pozycję" }).click();
      await page.getByRole("button", { name: "Usuń pozycję 3" }).click();
      await page.getByLabel("Pozycja 2", { exact: true }).selectOption({ label: second.name });
      await page.getByRole("button", { name: "Dodaj zestaw" }).click();
      await expect(notice("Dodano zestaw.")).toBeVisible();
      await expectFormToFit("the bundle form");
    });

    await test.step("the customer buys the bundle with the code", async () => {
      for (const { slug } of [first, second, single]) {
        await shop.goto(`/produkt/${slug}`);
        await shop.getByRole("button", { name: "Dodaj do koszyka", exact: true }).click();
        await expect(shop.getByText(/Dodano do koszyka/)).toBeVisible();
      }
      await shop.goto("/koszyk");
      // 15% of 100 zł.
      await expect(shop.getByText(bundleName)).toBeVisible();
      await expect(shop.getByText("W zestawie: −7,50 zł")).toHaveCount(2);
      await shop.getByLabel("Kod rabatowy").fill(code.toLowerCase());
      await shop.getByRole("button", { name: "Użyj" }).click();
      await expect(shop.getByText(`Rabat (${code})`)).toBeVisible();
      await expect(shop.getByText("Rabat: −7,50 zł")).toHaveCount(1);
      await expect(shop.getByText("127,50 zł").first()).toBeVisible();

      await shop.goto("/kasa");
      await expect(shop.getByText(bundleName).filter({ visible: true }).first()).toBeVisible();
      await fillContact(shop, customerEmail);
      await chooseLocker(shop);
      await shop.getByRole("radio", { name: /Przelew tradycyjny/ }).check();
      await acceptAndOrder(shop);
      await expect(shop).toHaveURL(orderPage);
      await expect(shop.getByText(bundleName)).toBeVisible();
      await expect(shop.getByText("−15,00 zł")).toBeVisible();
      await expect(shop.getByText(`Rabat (${code})`)).toBeVisible();
      await expect(shop.getByText("−7,50 zł")).toBeVisible();
      await expectNoSidewaysScroll(shop, "the order page");
    });

    await test.step("the order in the panel names both discounts", async () => {
      const heading = await shop.getByRole("heading", { level: 1 }).textContent();
      await page.goto(`/admin/zamowienia/${/\d+/.exec(heading ?? "")?.[0]}`);
      await expect(page.getByText(bundleName)).toBeVisible();
      await expect(page.getByText(`Rabat (${code})`)).toBeVisible();
    });

    await test.step("the list shows the usage and keeps what customers used", async () => {
      await page.goto("/admin/promocje");
      await expect(row(code)).toContainText("Użycia: 1 / 1");
      await expect(row(code)).toContainText("Wyczerpane");
      await row(code)
        .getByRole("button", { name: `Usuń ${code}` })
        .click();
      await expect(notice(/zostaje w historii/)).toBeInViewport();
      await expect(page.getByRole("dialog")).toHaveCount(0);

      await row(bundleName)
        .getByRole("button", { name: `Usuń ${bundleName}` })
        .click();
      const dialog = page.getByRole("dialog", { name: "Usunąć na stałe?" });
      await dialog.getByRole("button", { name: "Usuń na stałe" }).click();
      await expect(dialog.getByRole("alert")).toContainText("zostaje w historii");
      await dialog.getByRole("button", { name: "Wróć" }).click();

      for (const width of [1280, 768, 360]) {
        await page.setViewportSize({ width, height: 780 });
        await expectNoSidewaysScroll(page, `the list at ${width} px`);
        await expect(row(code).getByRole("switch", { name: `${code}: włączone` })).toBeVisible();
      }
      await page.setViewportSize({ width: 1440, height: 1000 });
    });

    await test.step("a used code cannot be redefined", async () => {
      await row(code)
        .getByRole("link", { name: `Edytuj ${code}` })
        .click();
      await expect(page.getByText(/Ten kod był już użyty/)).toBeVisible();
      await expect(page.getByLabel("Kod", { exact: true })).not.toBeEditable();
      await expect(page.getByLabel("Rabat (%)")).not.toBeEditable();
      await page.getByLabel("Limit użyć łącznie").fill("2");
      await saved(page);
    });

    await test.step("a sale switched off gives the old price back", async () => {
      await page.goto("/admin/promocje");
      const active = row(saleName).getByRole("switch", { name: `${saleName}: włączone` });
      await active.click();
      await expect(notice(`Wyłączono: ${saleName}.`)).toBeVisible();
      await expect(active).not.toBeChecked();
      await shop.goto(`/produkt/${onSale.slug}`);
      await expect(shop.getByText("50,00 zł").first()).toBeVisible();
      await expect(shop.getByText(/Najniższa cena z 30 dni/)).toHaveCount(0);
    });

    await test.step("a code nobody used can be deleted", async () => {
      await page.goto("/admin/promocje/kody/nowy");
      await page.getByLabel("Kod", { exact: true }).fill(`${code}-B`);
      await page.getByRole("radio", { name: "Darmowa dostawa" }).check();
      await expect(page.getByText("Darmowa dostawa dotyczy całego zamówienia.")).toBeVisible();
      await page.getByRole("switch", { name: "Włączone" }).click();
      await page.getByRole("button", { name: "Dodaj kod" }).click();
      await expect(notice("Dodano kod.")).toBeVisible();
      await page.goto("/admin/promocje");
      await expect(row(`${code}-B`)).toContainText("Wyłączone");
      await row(`${code}-B`)
        .getByRole("button", { name: `Usuń ${code}-B` })
        .click();
      await page.getByRole("button", { name: "Usuń na stałe" }).click();
      await expect(notice(`Usunięto: ${code}-B.`)).toBeVisible();
      await expect(row(`${code}-B`)).toHaveCount(0);
    });
  } finally {
    await removeOrdersOf(customerEmail);
    await removePromotions(tag);
    for (const { remove } of products) await remove();
  }
});

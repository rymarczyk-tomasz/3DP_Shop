import "dotenv/config";
import { expect, type Page, test } from "@playwright/test";
import { signedInCustomer } from "./accounts";
import { resetAuthRateLimits } from "./rate-limits";

// Stage 8b-1: the account panel (orders, addresses and pickup points, invoice data) and the
// checkout prefill. Runs in every project, Desktop Safari and iPhone 15 included.

const product = "/produkt/uchwyt-magnetyczny-na-pistolet-2-magazynki";

test.beforeEach(async () => {
  await resetAuthRateLimits();
});

function accountNav(page: Page) {
  return page.getByRole("navigation", { name: "Moje konto" });
}

async function addAddress(page: Page, street: string) {
  await page.getByRole("button", { name: "Dodaj adres" }).click();
  const dialog = page.getByRole("dialog", { name: "Dodaj adres" });
  await dialog.getByLabel("Imię i nazwisko").fill("Jan Testowy");
  await dialog.getByLabel("Ulica i numer").fill(street);
  await dialog.getByLabel("Kod pocztowy").fill("30-001");
  await dialog.getByLabel("Miejscowość").fill("Kraków");
  await dialog.getByRole("button", { name: "Zapisz" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText(`${street}, 30-001 Kraków`)).toBeVisible();
}

test.describe("account panel", () => {
  test("shows the menu, an empty order list and marks the current page", async ({ page }) => {
    await signedInCustomer(page, "panel");
    await expect(page.getByRole("heading", { level: 1, name: "Moje zamówienia" })).toBeVisible();
    await expect(page.getByText("Nie masz jeszcze zamówień.")).toBeVisible();
    await expect(accountNav(page).getByRole("link", { name: "Zamówienia" })).toHaveAttribute(
      "aria-current",
      "page",
    );

    await accountNav(page)
      .getByRole("link", { name: /^Adresy/ })
      .click();
    await expect(page).toHaveURL(/\/konto\/adresy$/);
    await expect(accountNav(page).getByRole("link", { name: /^Adresy/ })).toHaveAttribute(
      "aria-current",
      "page",
    );
    // The pages stay out of search engines.
    // WebKit may keep the previous page's tag next to the new one; every one must say noindex.
    const robots = await page
      .locator('head meta[name="robots"]')
      .evaluateAll((tags) => tags.map((tag) => tag.getAttribute("content") ?? ""));
    expect(robots.length).toBeGreaterThan(0);
    expect(robots.every((content) => content.includes("noindex"))).toBe(true);
  });

  test("offers the account and sign-out in the phone menu once signed in", async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, "the menu drawer is for phones");
    await signedInCustomer(page, "drawer");
    await page.goto("/");
    await page.getByRole("button", { name: "Otwórz menu" }).click();
    const drawer = page.getByRole("dialog", { name: "Menu" });
    await expect(drawer.getByRole("link", { name: "Moje konto" })).toBeVisible();
    await expect(drawer.getByRole("link", { name: "Zaloguj się" })).toHaveCount(0);

    await drawer.getByRole("link", { name: "Moje konto" }).click();
    await expect(page).toHaveURL(/\/konto$/);

    await page.getByRole("button", { name: "Otwórz menu" }).click();
    await page
      .getByRole("dialog", { name: "Menu" })
      .getByRole("button", { name: "Wyloguj się" })
      .click();
    await expect(page).toHaveURL(/\/$/);
    await page.getByRole("button", { name: "Otwórz menu" }).click();
    await expect(
      page.getByRole("dialog", { name: "Menu" }).getByRole("link", { name: "Zaloguj się" }),
    ).toBeVisible();
  });

  test("hides the guest prompts from a signed-in customer", async ({ page }) => {
    await signedInCustomer(page, "guestless");
    await page.goto("/");
    await expect(
      page.getByRole("contentinfo").getByRole("link", { name: "Moje zamówienia" }),
    ).toBeVisible();
    await expect(
      page.getByRole("contentinfo").getByRole("link", { name: "Zaloguj się" }),
    ).toHaveCount(0);

    await page.goto(product);
    await page.getByRole("button", { name: "Dodaj do koszyka", exact: true }).click();
    await expect(page.getByText(/Dodano do koszyka/)).toBeVisible();
    for (const path of ["/koszyk", "/kasa"]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(page.getByText("Zaloguj się")).toHaveCount(0);
    }
  });

  test("adds, edits, sets the default and removes delivery addresses", async ({ page }) => {
    await signedInCustomer(page, "addresses");
    await page.goto("/konto/adresy");
    await addAddress(page, "Pierwsza 1");
    await addAddress(page, "Druga 2");

    const second = page.getByRole("listitem").filter({ hasText: "Druga 2" });
    await expect(page.getByRole("listitem").filter({ hasText: "Pierwsza 1" })).toContainText(
      "Domyślny",
    );
    await second.getByRole("button", { name: /^Ustaw jako domyślny/ }).click();
    await expect(second).toContainText("Domyślny");

    await second.getByRole("button", { name: /^Edytuj/ }).click();
    const dialog = page.getByRole("dialog", { name: "Edytuj adres" });
    await dialog.getByLabel("Ulica i numer").fill("Druga 22");
    await dialog.getByRole("button", { name: "Zapisz" }).click();
    await expect(page.getByText("Druga 22, 30-001 Kraków")).toBeVisible();

    const edited = page.getByRole("listitem").filter({ hasText: "Druga 22" });
    await edited.getByRole("button", { name: /^Usuń/ }).click();
    await edited.getByRole("button", { name: "Na pewno usunąć?" }).click();
    await expect(page.getByText("Druga 22, 30-001 Kraków")).toBeHidden();
    // The remaining address takes over as the default.
    await expect(page.getByRole("listitem").filter({ hasText: "Pierwsza 1" })).toContainText(
      "Domyślny",
    );
  });

  test("checks form fields on the server rules before saving", async ({ page }) => {
    await signedInCustomer(page, "invalid");
    await page.goto("/konto/dane");
    await page.getByRole("button", { name: "Dodaj firmę" }).click();
    const dialog = page.getByRole("dialog", { name: "Dodaj firmę" });
    await dialog.getByLabel("NIP").fill("1234567890");
    await dialog.getByRole("button", { name: "Zapisz" }).click();
    await expect(dialog.getByText("Ten NIP jest niepoprawny. Sprawdź cyfry.")).toBeVisible();
    // iOS keeps the page still on focus only with 16 px fields.
    const fontSize = await dialog
      .getByLabel("NIP")
      .evaluate((input) => getComputedStyle(input).fontSize);
    expect(fontSize).toBe("16px");

    await dialog.getByLabel("NIP").fill("1234563218");
    await dialog.getByRole("button", { name: "Pobierz z GUS" }).click();
    await expect(dialog.getByLabel("Nazwa firmy")).toHaveValue("Firma Testowa sp. z o.o.");
    await dialog.getByRole("button", { name: "Zapisz" }).click();
    await expect(page.getByText("Testowa 1/2, 00-001 Warszawa")).toBeVisible();
  });

  test("fills the checkout from saved data and lists the order with a reorder button", async ({
    page,
  }) => {
    const email = await signedInCustomer(page, "prefill");

    await page.goto("/konto/dane");
    await page.getByLabel("Telefon").fill("600 100 200");
    await page.getByRole("button", { name: "Zapisz", exact: true }).click();
    await expect(page.getByText("Zapisano.")).toBeVisible();

    await page.goto("/konto/adresy");
    await page.getByRole("button", { name: "Szukaj na liście" }).click();
    const picker = page.getByRole("dialog", { name: "Wybierz paczkomat" });
    await picker.getByLabel("Szukaj paczkomatu").fill("Kraków");
    await picker.getByRole("button", { name: "Wybierz Paczkomat MCK03K" }).click();
    await expect(page.getByText("Fikcyjna 5, 30-001 Kraków")).toBeVisible();

    await page.goto(product);
    await page.getByRole("button", { name: "Dodaj do koszyka", exact: true }).click();
    await expect(page.getByText(/Dodano do koszyka/)).toBeVisible();
    await page.goto("/kasa");
    await expect(page.getByLabel("Imię i nazwisko")).toHaveValue("Jan Testowy");
    await expect(page.getByLabel("E-mail", { exact: true })).toHaveValue(email);
    await expect(page.getByLabel("Telefon")).toHaveValue("600100200");
    await expect(page.getByText("Paczkomat MCK03K, Fikcyjna 5, 30-001 Kraków")).toBeVisible();

    await page.getByRole("radio", { name: /Przelew tradycyjny/ }).check();
    await page.getByRole("checkbox", { name: /Akceptuję regulamin/ }).check();
    await page.getByRole("button", { name: "Zamawiam i płacę" }).filter({ visible: true }).click();
    await expect(page).toHaveURL(/\/zamowienie\//);
    const number = (await page.getByRole("heading", { level: 1 }).textContent())?.match(/\d+/)?.[0];

    await page.goto("/konto");
    const card = page.getByTestId(`order-${number}`);
    await expect(card).toHaveAttribute("open", "");
    await expect(card.getByText("Oczekuje na płatność").first()).toBeVisible();
    await expect(card.getByRole("list", { name: "Postęp zamówienia" })).toBeVisible();
    await expect(card.getByRole("link", { name: "Przejdź do płatności" })).toBeVisible();

    await card.getByRole("button", { name: "Zamów ponownie" }).click();
    await expect(page).toHaveURL(/\/koszyk$/);
  });
});

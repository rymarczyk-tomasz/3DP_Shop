import { expect, type Page, test } from "@playwright/test";
import { addProduct, runOnE2eDatabase } from "./admin";
import { acceptAndOrder, chooseLocker, fillContact, orderPage } from "./checkout-steps";
import { expectEmail } from "./mailpit";
import { resetAuthRateLimits } from "./rate-limits";

// Seed data: 59,99 zł, ready to ship. Lockers and payments come from the mock providers.
const product = "/produkt/uchwyt-magnetyczny-na-pistolet-2-magazynki";

async function goToCheckout(page: Page, path = product) {
  await page.goto(path);
  await page.getByRole("button", { name: "Dodaj do koszyka", exact: true }).click();
  await expect(page.getByText(/Dodano do koszyka/)).toBeVisible();
  await page.goto("/koszyk");
  // "Dostawa i płatność" below 640 px, the full label above.
  await page.getByRole("link", { name: /dostaw\w* i płatnoś/i }).click();
  await expect(page).toHaveURL(/\/kasa$/);
  await expect(page.getByRole("heading", { level: 1, name: "Dostawa i płatność" })).toBeVisible();
}

// Orders from every project come from one address; start below the hourly limit.
test.beforeEach(async () => {
  await resetAuthRateLimits();
});

test.describe("checkout", () => {
  test("orders to a locker with a bank transfer and shows the transfer details", async ({
    page,
  }) => {
    await goToCheckout(page);
    await fillContact(page);
    await chooseLocker(page);
    await page.getByRole("radio", { name: /Przelew tradycyjny/ }).check();

    const [response] = await Promise.all([
      page.waitForResponse((item) => orderPage.test(new URL(item.url()).pathname)),
      acceptAndOrder(page),
    ]);
    await expect(page).toHaveURL(orderPage);
    expect(await response.headerValue("referrer-policy")).toBe("no-referrer");
    // Exactly one robots tag: the order page's own, not the checkout's left behind.
    const robots = page.locator('head meta[name="robots"]');
    await expect(robots).toHaveCount(1);
    await expect(robots).toHaveAttribute("content", /noindex/);

    await expect(page.getByRole("heading", { level: 1, name: /Zamówienie \d+/ })).toBeVisible();
    await expect(page.getByText("Oczekuje na płatność")).toBeVisible();
    await expect(page.getByText("Numer konta")).toBeVisible();
    await expect(page.getByText(/Termin wpłaty:/)).toBeVisible();
    await expect(page.getByText("Paczkomat MCK03K, Fikcyjna 5, 30-001 Kraków")).toBeVisible();
    // The order empties the cart.
    await page.goto("/koszyk");
    await expect(page.getByRole("heading", { name: "Koszyk jest pusty" })).toBeVisible();
  });

  test("pays online through the mock operator and returns paid", async ({ page }) => {
    await goToCheckout(page);
    await fillContact(page);
    await page.getByRole("radio", { name: /DPD/ }).check();
    await page.getByLabel("Ulica i numer").fill("Kurierska 2");
    await page.getByLabel("Kod pocztowy").fill("30-001");
    await page.getByLabel("Miejscowość").fill("Kraków");
    await page.getByRole("radio", { name: /Płatność online/ }).check();
    await acceptAndOrder(page);

    await expect(page).toHaveURL(/\/dev\/platnosc\/mock_/);
    await page.getByRole("button", { name: "Płatność udana" }).click();
    await expect(page).toHaveURL(orderPage);
    await expect(page.getByText("Płatność otrzymana. Dziękujemy!")).toBeVisible();
    await expect(page.getByText("Kurierska 2, 30-001 Kraków")).toBeVisible();

    // A paid order needs no reminder.
    await page.goto("/koszyk");
    await expect(page.getByRole("heading", { name: "Koszyk jest pusty" })).toBeVisible();
    await expect(page.getByText(/Masz nieopłacone zamówienie/)).toBeHidden();
  });

  test("brings a customer who left the payment page back to the unpaid order", async ({ page }) => {
    await goToCheckout(page);
    await fillContact(page);
    await chooseLocker(page);
    await page.getByRole("radio", { name: /Płatność online/ }).check();
    await acceptAndOrder(page);
    await expect(page).toHaveURL(/\/dev\/platnosc\/mock_/);

    // "Back" on the payment page skips the checkout that placed the order and opens the cart,
    // which points to the unpaid order.
    await page.goBack();
    await expect(page).toHaveURL(/\/koszyk$/);
    await expect(page.getByRole("heading", { name: "Koszyk jest pusty" })).toBeVisible();
    const banner = page
      .getByRole("status")
      .filter({ hasText: /Masz nieopłacone zamówienie nr \d+\./ });
    await expect(banner).toBeVisible();
    await banner.getByRole("link", { name: "Dokończ płatność" }).click();
    await expect(page).toHaveURL(orderPage);
    await expect(page.getByRole("heading", { level: 1, name: /Zamówienie \d+/ })).toBeVisible();
  });

  test("keeps an underpaid order unpaid and alerts the admin by e-mail", async ({ page }) => {
    await goToCheckout(page);
    await fillContact(page);
    await chooseLocker(page);
    await page.getByRole("radio", { name: /Płatność online/ }).check();
    await acceptAndOrder(page);

    await expect(page).toHaveURL(/\/dev\/platnosc\/mock_/);
    await page.getByRole("button", { name: "Udana, ale z inną kwotą" }).click();
    await expect(page).toHaveURL(orderPage);
    const heading = await page
      .getByRole("heading", { level: 1, name: /Zamówienie \d+/ })
      .textContent();
    const orderNumber = heading?.match(/\d+/)?.[0];
    expect(orderNumber).toBeDefined();

    await expect(page.getByText("Oczekuje na płatność")).toBeVisible();
    await expect(page.getByText("Płatność otrzymana. Dziękujemy!")).toBeHidden();
    // The address comes from ADMIN_NOTIFY_EMAIL in playwright.config.ts.
    await expectEmail(
      "e2e-admin@example.com",
      `[3DP] Niezgodna kwota płatności: zamówienie ${orderNumber}`,
    );
  });

  test("pays with BLIK and waits for the bank app confirmation", async ({ page }) => {
    await goToCheckout(page);
    await fillContact(page);
    await chooseLocker(page);
    await page.getByRole("radio", { name: /BLIK/ }).check();
    await page.getByLabel("Kod BLIK").fill("777123");
    await acceptAndOrder(page);

    await expect(page).toHaveURL(orderPage);
    // The mock confirms after about two seconds and the page refreshes on its own.
    await expect(page.getByText("Płatność otrzymana. Dziękujemy!")).toBeVisible({
      timeout: 20_000,
    });
  });

  test("shows the field errors and the consent requirement", async ({ page }) => {
    await goToCheckout(page);
    await page.getByRole("button", { name: "Zamawiam i płacę" }).filter({ visible: true }).click();

    await expect(page.getByText("Podaj imię i nazwisko.")).toBeVisible();
    await expect(page.getByText("Podaj poprawny adres e-mail.")).toBeVisible();
    await expect(page.getByText("Wybierz paczkomat.")).toBeVisible();
    await expect(page.getByText(/zaakceptuj regulamin i potwierdź/).first()).toBeVisible();
    await expect(page.getByLabel("Imię i nazwisko")).toBeFocused();

    await page.getByRole("switch", { name: "Chcę fakturę VAT na firmę" }).click();
    await page.getByLabel("NIP").fill("1234563217");
    await page.getByLabel("NIP").blur();
    await expect(page.getByText("Ten NIP jest niepoprawny. Sprawdź cyfry.")).toBeVisible();
    await expect(page).toHaveURL(/\/kasa$/);
  });

  test("fills the company in by its NIP, and by hand when the register fails", async ({ page }) => {
    await goToCheckout(page);
    await page.getByRole("switch", { name: "Chcę fakturę VAT na firmę" }).click();
    const lookUp = page.getByRole("button", { name: "Pobierz z GUS" });
    const nip = page.getByLabel("NIP");
    const companyName = page.getByLabel("Nazwa firmy");

    await nip.fill("1234563217");
    await lookUp.click();
    await expect(page.getByText("Ten NIP jest niepoprawny. Sprawdź cyfry.").first()).toBeVisible();

    await nip.fill("123-456-32-18");
    await lookUp.click();
    await expect(
      page.getByText("Dane firmy uzupełnione. Sprawdź, czy się zgadzają."),
    ).toBeVisible();
    await expect(companyName).toHaveValue("Firma Testowa sp. z o.o.");
    await expect(page.getByLabel("Ulica i numer")).toHaveValue("Testowa 1/2");
    await expect(page.getByLabel("Kod pocztowy")).toHaveValue("00-001");
    await expect(page.getByLabel("Miejscowość")).toHaveValue("Warszawa");

    // An answer that comes late leaves what was typed meanwhile.
    let answer = () => {};
    const typed = new Promise<void>((resolve) => (answer = resolve));
    await page.route("**/api/gus", async (route) => {
      await typed;
      await route.continue();
    });
    await page.getByLabel("Miejscowość").fill("Inna");
    await lookUp.click();
    await companyName.fill("Wpisana ręcznie");
    answer();
    await expect(page.getByLabel("Miejscowość")).toHaveValue("Warszawa");
    await expect(companyName).toHaveValue("Wpisana ręcznie");

    await page.unroute("**/api/gus");
    await page.route("**/api/gus", (route) => route.abort());
    await lookUp.click();
    await expect(page.getByText("Nie udało się pobrać danych. Wpisz je ręcznie.")).toBeVisible();
    await expect(companyName).toHaveValue("Wpisana ręcznie");

    await fillContact(page);
    await chooseLocker(page);
    await page.getByRole("radio", { name: /Przelew tradycyjny/ }).check();
    await acceptAndOrder(page);
    await expect(page).toHaveURL(orderPage);
  });

  test("keeps the typed data when the delivery and payment options change", async ({ page }) => {
    await goToCheckout(page);
    await chooseLocker(page);
    await page.getByRole("radio", { name: /BLIK/ }).check();
    await page.getByLabel("Kod BLIK").fill("777123");

    await page
      .getByRole("radio", { name: /Kurier/ })
      .first()
      .check();
    await page.getByLabel("Ulica i numer").fill("ul. Testowa 1");
    await page.getByRole("radio", { name: /Przelew tradycyjny/ }).check();
    await expect(page.getByLabel("Kod BLIK")).toBeHidden();

    await page.getByRole("radio", { name: /Paczkomat/ }).check();
    await expect(page.getByText("Paczkomat MCK03K, Fikcyjna 5, 30-001 Kraków")).toBeVisible();
    await page.getByRole("radio", { name: /BLIK/ }).check();
    await expect(page.getByLabel("Kod BLIK")).toHaveValue("777123");
    await page
      .getByRole("radio", { name: /Kurier/ })
      .first()
      .check();
    await expect(page.getByLabel("Ulica i numer")).toHaveValue("ul. Testowa 1");
  });

  test("keeps the order button above the home indicator on phones", async ({ page, isMobile }) => {
    test.skip(!isMobile, "The bottom bar exists only on phones.");
    await goToCheckout(page);

    const bar = page.getByRole("button", { name: "Zamawiam i płacę" }).filter({ visible: true });
    await expect(bar).toBeInViewport();
    const box = await bar.boundingBox();
    const viewport = page.viewportSize();
    expect(box && viewport && box.y + box.height).toBeLessThanOrEqual(viewport?.height ?? 0);

    // Typing hides the bar, so the keyboard never pushes it over the field.
    await page.getByLabel("Imię i nazwisko").focus();
    await expect(bar).toBeHidden();
    await page.getByLabel("Imię i nazwisko").blur();
    await expect(
      page.getByRole("button", { name: "Zamawiam i płacę" }).filter({ visible: true }),
    ).toBeVisible();
  });

  test("orders nothing for an amount the customer has not seen", async ({ page }) => {
    const own = await addProduct();
    try {
      await goToCheckout(page, `/produkt/${own.slug}`);
      await fillContact(page);
      await chooseLocker(page);
      await page.getByRole("radio", { name: /Przelew tradycyjny/ }).check();
      await runOnE2eDatabase(
        `UPDATE "PriceHistory" SET "effectiveGross" = 7000, "regularGross" = 7000
         WHERE "productId" = $1`,
        [own.id],
      );
      await acceptAndOrder(page);

      await expect(page.getByRole("alert").filter({ hasText: "Kwota" })).toBeFocused();
      await expect(page).toHaveURL(/\/kasa$/);
      await expect(page.getByText("70,00 zł").first()).toBeVisible();
      await expect(page.getByLabel("Imię i nazwisko")).toHaveValue("Jan Testowy");
      await page
        .getByRole("button", { name: "Zamawiam i płacę" })
        .filter({ visible: true })
        .click();
      await expect(page).toHaveURL(orderPage);
    } finally {
      await own.remove();
    }
  });

  test("sends an empty cart back to the cart page", async ({ page }) => {
    await page.goto("/kasa");
    await expect(page).toHaveURL(/\/koszyk$/);
  });
});

test.describe("order page", () => {
  test("answers 404 for an unknown token", async ({ page }) => {
    const response = await page.goto(`/zamowienie/${"a".repeat(43)}`);
    expect(response?.status()).toBe(404);
  });
});

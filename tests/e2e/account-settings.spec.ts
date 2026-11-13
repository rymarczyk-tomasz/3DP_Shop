import "dotenv/config";
import { expect, type Page, test } from "@playwright/test";
import { password, signedInCustomer, signIn } from "./accounts";
import { expectEmail, findMessages, linkIn } from "./mailpit";
import { resetAuthRateLimits } from "./rate-limits";

// Stage 8b-2: returns and complaints (account and guest), account settings and account deletion.
// Runs in every project, Desktop Safari and iPhone 15 included.

const product = "/produkt/uchwyt-magnetyczny-na-pistolet-2-magazynki";
const orderPage = /\/zamowienie\/[A-Za-z0-9_-]{43}$/;

test.beforeEach(async () => {
  await resetAuthRateLimits();
});

// Places an order paid through the mock operator; ends on the paid order page.
async function payForOrder(page: Page, guestEmail?: string) {
  await page.goto(product);
  await page.getByRole("button", { name: "Dodaj do koszyka", exact: true }).click();
  await expect(page.getByText(/Dodano do koszyka/)).toBeVisible();
  await page.goto("/kasa");
  if (guestEmail) {
    await page.getByLabel("Imię i nazwisko").fill("Jan Testowy");
    await page.getByLabel("E-mail").fill(guestEmail);
  }
  await page.getByLabel("Telefon").fill("600 100 200");
  await page.getByRole("radio", { name: /DPD/ }).check();
  await page.getByLabel("Ulica i numer").fill("Kurierska 2");
  await page.getByLabel("Kod pocztowy").fill("30-001");
  await page.getByLabel("Miejscowość").fill("Kraków");
  await page.getByRole("radio", { name: /Płatność online/ }).check();
  await page.getByRole("checkbox", { name: /Akceptuję regulamin/ }).check();
  await page.getByRole("button", { name: "Zamawiam i płacę" }).filter({ visible: true }).click();
  await expect(page).toHaveURL(/\/dev\/platnosc\/mock_/);
  await page.getByRole("button", { name: "Płatność udana" }).click();
  await expect(page).toHaveURL(orderPage);
  await expect(page.getByText("Płatność otrzymana. Dziękujemy!")).toBeVisible();
}

async function sendReturn(page: Page, type: RegExp, reason?: string) {
  await page.getByRole("radio", { name: type }).check();
  await page.getByLabel(/^Ilość do zgłoszenia/).selectOption("1");
  if (reason) await page.getByLabel(/Opis wady|Powód/).fill(reason);
  await page.getByRole("button", { name: "Wyślij zgłoszenie" }).click();
  await expect(page.getByText(/Przyjęliśmy zgłoszenie #\d+/)).toBeVisible();
}

test.describe("returns and complaints", () => {
  test("lets a signed-in customer withdraw from a paid order and confirms by e-mail", async ({
    page,
  }) => {
    const email = await signedInCustomer(page, "zwrot");
    await payForOrder(page);

    await page.goto("/konto");
    await page.getByRole("link", { name: "Zgłoś zwrot" }).first().click();
    await expect(page).toHaveURL(/\/konto\/zwroty\/nowy\?zamowienie=\d+$/);
    await sendReturn(page, /Odstąpienie od umowy/);

    await page.goto("/konto/zwroty");
    await expect(page.getByText(/Zgłoszenie #\d+/)).toBeVisible();
    await expect(page.getByText("Przyjęte")).toBeVisible();
    const message = await expectEmailMatching(
      email,
      /^Potwierdzenie zgłoszenia #\d+ do zamówienia \d+/,
    );
    expect(message.Subject).toContain("3DP");
  });

  test("lets a guest file a complaint on the order page", async ({ page }) => {
    const email = `e2e.gosc.${Date.now()}.${Math.random().toString(36).slice(2, 7)}@example.com`;
    await payForOrder(page, email);

    await expect(page.getByRole("heading", { name: "Zwrot lub reklamacja" })).toBeVisible();
    await expect(page.getByText(/Link do zamówienia jest ważny 90 dni/)).toBeVisible();
    // A complaint needs a description.
    await page.getByRole("radio", { name: /Reklamacja/ }).check();
    await page.getByLabel(/^Ilość do zgłoszenia/).selectOption("1");
    await page.getByRole("button", { name: "Wyślij zgłoszenie" }).click();
    await expect(page.getByText("Opisz wadę (co najmniej 10 znaków).")).toBeVisible();

    await sendReturn(page, /Reklamacja/, "Magnes odkleił się po tygodniu.");
    await expectEmailMatching(email, /^Potwierdzenie zgłoszenia #\d+ do zamówienia \d+/);
  });
});

// Like expectEmail, for a subject that carries numbers.
async function expectEmailMatching(to: string, subject: RegExp) {
  let found: Awaited<ReturnType<typeof findMessages>>[number] | undefined;
  await expect
    .poll(
      async () => {
        found = (await findMessages(to)).find((message) => subject.test(message.Subject));
        return Boolean(found);
      },
      { message: `e-mail ${subject} to ${to}`, timeout: 15_000 },
    )
    .toBe(true);
  return found!;
}

test.describe("account settings", () => {
  test("switches the newsletter, downloads the data and signs out everywhere", async ({ page }) => {
    const email = await signedInCustomer(page, "ustawienia");
    await page.goto("/konto/ustawienia");
    await expect(page.getByRole("heading", { level: 1, name: "Ustawienia i hasło" })).toBeVisible();

    await page.getByRole("switch", { name: /Newsletter/ }).click();
    await expect(page.getByText("Zapisano na newsletter.")).toBeVisible();

    // The link downloads the file; its content is checked with the same session cookies
    // (WebKit under Playwright does not report the download event reliably).
    const exportLink = page.getByRole("link", { name: "Pobierz moje dane" });
    await expect(exportLink).toHaveAttribute("href", "/api/konto/eksport");
    await expect(exportLink).toHaveAttribute("download", "");
    const response = await page.request.get("/api/konto/eksport");
    expect(response.headers()["content-disposition"]).toMatch(/^attachment; filename=".+\.json"$/);
    expect(response.headers()["cache-control"]).toBe("no-store");
    const data = (await response.json()) as {
      profile: { email: string; marketingConsent: boolean };
    };
    expect(data.profile).toMatchObject({ email, marketingConsent: true });

    await expect(page.getByText("to urządzenie")).toBeVisible();
    await page.getByRole("button", { name: "Wyloguj ze wszystkich urządzeń" }).click();
    await expect(page).toHaveURL(/\/logowanie$/);
    await page.goto("/konto");
    await expect(page).toHaveURL(/\/logowanie\?next=%2Fkonto$/);
  });

  test("changes the password and signs in with the new one", async ({ page }) => {
    const email = await signedInCustomer(page, "haslo");
    const next = "E2e-new-customer-password-2";
    await page.goto("/konto/ustawienia");
    await page.getByLabel("Obecne hasło").first().fill(password);
    await page.getByLabel("Nowe hasło").fill(next);
    await page.getByRole("button", { name: "Zmień hasło" }).click();
    await expect(page.getByText(/Hasło zmienione/)).toBeVisible();

    await page.getByRole("button", { name: "Wyloguj ze wszystkich urządzeń" }).click();
    await expect(page).toHaveURL(/\/logowanie$/);
    await signIn(page, email, next);
    await expect(page).toHaveURL(/\/konto$/);
  });

  test("deletes the account only after the e-mail link and the confirmation button", async ({
    page,
  }) => {
    const email = await signedInCustomer(page, "usun");
    await page.goto("/konto/ustawienia");
    const section = page
      .locator("div")
      .filter({ has: page.getByRole("heading", { name: "Usunięcie konta" }) })
      .last();
    await section.getByLabel("Obecne hasło").fill(password);
    await section.getByRole("button", { name: "Wyślij link do usunięcia konta" }).click();
    await expect(page.getByText(/Wysłaliśmy link na Twój adres e-mail/)).toBeVisible();

    const message = await expectEmail(email, "Potwierdź usunięcie konta w 3DP");
    const link = await linkIn(message, "/konto/usun");
    // Opening the link deletes nothing: the account still works.
    await page.goto(link);
    await expect(page.getByRole("heading", { name: "Usunąć konto na zawsze?" })).toBeVisible();
    await page.goto("/konto");
    await expect(page.getByRole("heading", { level: 1, name: "Moje zamówienia" })).toBeVisible();

    // On a device without a session the link leads through sign-in and back to the same page.
    await page.context().clearCookies();
    await page.goto(link);
    await expect(page).toHaveURL(/\/logowanie\?next=%2Fkonto%2Fusun%3Ftoken%3D/);
    await signIn(page, email);
    await expect(page).toHaveURL(/\/konto\/usun\?token=/);
    await page.getByRole("button", { name: "Usuń konto na zawsze" }).click();
    await expect(page).toHaveURL(/\/konto-usuniete$/);
    await expect(page.getByRole("heading", { name: "Konto zostało usunięte" })).toBeVisible();
    await expectEmail(email, "Konto w 3DP zostało usunięte");

    // The session is gone and the old password opens nothing.
    await page.goto("/konto");
    await expect(page).toHaveURL(/\/logowanie\?next=%2Fkonto$/);
    await signIn(page, email);
    await expect(page.getByRole("alert")).toBeVisible();
    await expect(page).toHaveURL(/\/logowanie/);
  });
});

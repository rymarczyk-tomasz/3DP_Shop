import "dotenv/config";
import { expect, type Page, test } from "@playwright/test";
import { expectEmail, linkIn } from "./mailpit";
import { resetAuthRateLimits } from "./rate-limits";

// Stage 8a: accounts, sign-in, password reset and the admin's first sign-in. Google and the
// full 2FA flow are covered by the integration tests (tests/integration/auth-*.test.ts).

const password = "E2e-customer-password-1";

test.beforeEach(async () => {
  await resetAuthRateLimits();
});
const product = "/produkt/uchwyt-magnetyczny-na-pistolet-2-magazynki";

const newEmail = (tag: string) =>
  `e2e.${tag}.${Date.now()}.${Math.random().toString(36).slice(2, 7)}@example.com`;

async function register(page: Page, email: string) {
  await page.goto("/rejestracja");
  await page.getByLabel("Imię i nazwisko").fill("Jan Testowy");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Hasło", { exact: true }).fill(password);
  await page.getByRole("checkbox", { name: /Akceptuję regulamin/ }).check();
  await page.getByRole("button", { name: "Załóż konto" }).click();
  await expect(page.getByRole("heading", { name: "Sprawdź skrzynkę" })).toBeVisible();
}

async function verify(page: Page, email: string) {
  const message = await expectEmail(email, "Potwierdź adres e-mail w 3DP");
  await page.goto(await linkIn(message, "/verify-email"));
  await expect(page.getByText("Adres e-mail potwierdzony")).toBeVisible();
}

async function signIn(page: Page, email: string, pass = password) {
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Hasło", { exact: true }).fill(pass);
  await page.getByRole("button", { name: "Zaloguj się", exact: true }).click();
}

test.describe("customer account", () => {
  test("registers, confirms the e-mail and signs in", async ({ page, isMobile }) => {
    const email = newEmail("register");
    await register(page, email);
    await verify(page, email);

    await signIn(page, email);
    await expect(page).toHaveURL(/\/konto$/);
    await expect(page.getByRole("heading", { name: "Moje zamówienia" })).toBeVisible();
    // On phones the account link sits in the menu drawer.
    if (!isMobile) {
      await expect(
        page.getByRole("banner").getByRole("link", { name: "Moje konto" }),
      ).toBeVisible();
    }
  });

  test("answers an existing e-mail like a new one and warns its owner", async ({ page }) => {
    const email = newEmail("existing");
    await register(page, email);
    await register(page, email);
    await expectEmail(email, "Próba założenia konta w 3DP");
  });

  test("shows one message for a wrong password and an unknown e-mail", async ({ page }) => {
    const email = newEmail("wrong");
    await register(page, email);
    await verify(page, email);

    // Next.js has its own role="alert" route announcer, so the message is found by its text.
    const message = page.getByRole("alert").filter({ hasText: "Nieprawidłowy e-mail lub hasło." });
    await signIn(page, email, "Wrong-password-123");
    await expect(message).toBeVisible();
    await page.reload();
    await signIn(page, newEmail("nobody"));
    await expect(message).toBeVisible();
  });

  test("resets the password by e-mail", async ({ page }) => {
    const email = newEmail("reset");
    await register(page, email);
    await verify(page, email);

    await page.getByRole("link", { name: "Nie pamiętasz hasła?" }).click();
    await expect(
      page.getByRole("heading", { level: 1, name: "Nie pamiętasz hasła?" }),
    ).toBeVisible();
    await page.getByLabel("E-mail").fill(email);
    await page.getByRole("button", { name: "Wyślij link" }).click();
    await expect(page.getByText(/Jeśli konto z tym adresem istnieje/)).toBeVisible();

    const message = await expectEmail(email, "Ustaw nowe hasło w 3DP");
    await page.goto(await linkIn(message, "/reset-password/"));
    await expect(page).toHaveURL(/\/nowe-haslo\?token=/);
    await page.getByLabel("Nowe hasło").fill("E2e-new-password-2");
    await page.getByLabel("Powtórz hasło").fill("E2e-new-password-2");
    await page.getByRole("button", { name: "Zapisz hasło" }).click();
    await expect(page.getByText("Hasło zmienione")).toBeVisible();

    await signIn(page, email, "E2e-new-password-2");
    await expect(page).toHaveURL(/\/konto$/);
  });

  test("keeps the guest cart after sign-in", async ({ page }) => {
    const email = newEmail("cart");
    await register(page, email);
    await verify(page, email);

    await page.goto(product);
    await page.getByRole("button", { name: "Dodaj do koszyka", exact: true }).click();
    await expect(page.getByText(/Dodano do koszyka/)).toBeVisible();

    await page.goto("/logowanie?next=/koszyk");
    await signIn(page, email);
    await expect(page).toHaveURL(/\/koszyk$/);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("(1)");
  });
});

test.describe("protected areas", () => {
  test("send a signed-out visitor to sign-in and keep the way back", async ({ page }) => {
    await page.goto("/konto");
    await expect(page).toHaveURL(/\/logowanie\?next=%2Fkonto$/);
  });

  test("hide the admin panel from customers and close its API", async ({ page, request }) => {
    const email = newEmail("not-admin");
    await register(page, email);
    await verify(page, email);
    await signIn(page, email);
    await expect(page).toHaveURL(/\/konto$/);

    const response = await page.goto("/admin");
    expect(response?.status()).toBe(404);
    const api = await request.get("/api/admin/orders");
    expect(api.status()).toBe(401);
  });

  test("let the admin in only to the 2FA setup until it is on", async ({ page }) => {
    const email = process.env.ADMIN_EMAIL;
    const adminPassword = process.env.ADMIN_PASSWORD;
    test.skip(!email || !adminPassword, "ADMIN_EMAIL and ADMIN_PASSWORD come from the seed");

    await page.goto("/logowanie?next=/admin");
    await signIn(page, email!, adminPassword);
    await expect(page).toHaveURL(/\/admin\/zabezpieczenia$/);
    await expect(page.getByRole("heading", { name: "Włącz weryfikację dwuetapową" })).toBeVisible();

    await page.goto("/admin");
    await expect(page).toHaveURL(/\/admin\/zabezpieczenia$/);
  });
});

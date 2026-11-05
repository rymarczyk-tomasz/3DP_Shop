import { expect, type Page } from "@playwright/test";
import { expectEmail, linkIn } from "./mailpit";

// Shared by the account e2e suites: a fresh customer, registered and confirmed through Mailpit.

export const password = "E2e-customer-password-1";

export const newEmail = (tag: string) =>
  `e2e.${tag}.${Date.now()}.${Math.random().toString(36).slice(2, 7)}@example.com`;

export async function register(page: Page, email: string) {
  await page.goto("/rejestracja");
  await page.getByLabel("Imię i nazwisko").fill("Jan Testowy");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Hasło", { exact: true }).fill(password);
  await page.getByRole("checkbox", { name: /Akceptuję regulamin/ }).check();
  await page.getByRole("button", { name: "Załóż konto" }).click();
  await expect(page.getByRole("heading", { name: "Sprawdź skrzynkę" })).toBeVisible();
}

export async function verify(page: Page, email: string) {
  const message = await expectEmail(email, "Potwierdź adres e-mail w 3DP");
  await page.goto(await linkIn(message, "/verify-email"));
  await expect(page.getByText("Adres e-mail potwierdzony")).toBeVisible();
}

export async function signIn(page: Page, email: string, pass = password) {
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Hasło", { exact: true }).fill(pass);
  await page.getByRole("button", { name: "Zaloguj się", exact: true }).click();
}

// Registers, confirms and signs in; ends on /konto.
export async function signedInCustomer(page: Page, tag: string): Promise<string> {
  const email = newEmail(tag);
  await register(page, email);
  await verify(page, email);
  await page.goto("/logowanie");
  await signIn(page, email);
  await expect(page).toHaveURL(/\/konto$/);
  return email;
}

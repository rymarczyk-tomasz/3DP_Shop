import { expect, type Page } from "@playwright/test";

// The steps of the checkout form, for every suite that places an order.

export async function fillContact(page: Page, email = `e2e.${Date.now()}@example.com`) {
  await page.getByLabel("Imię i nazwisko").fill("Jan Testowy");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Telefon").fill("600 100 200");
}

export async function chooseLocker(page: Page) {
  // The mock offers the map too (E2E_MOCK_PICKUP_MAP), so the list is the second button.
  await page.getByRole("button", { name: "Szukaj na liście" }).click();
  const dialog = page.getByRole("dialog", { name: "Wybierz paczkomat" });
  await dialog.getByLabel("Szukaj paczkomatu").fill("Kraków");
  await dialog.getByRole("button", { name: "Wybierz Paczkomat MCK03K" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText("Paczkomat MCK03K, Fikcyjna 5, 30-001 Kraków")).toBeVisible();
}

export async function acceptAndOrder(page: Page) {
  await page.getByRole("checkbox", { name: /Akceptuję regulamin/ }).check();
  await page.getByRole("button", { name: "Zamawiam i płacę" }).filter({ visible: true }).click();
}

export const orderPage = /\/zamowienie\/[A-Za-z0-9_-]{43}$/;

const product = "/produkt/uchwyt-magnetyczny-na-pistolet-2-magazynki";

// The cart with one product and the checkout filled in for a courier; only the payment is left.
export async function fillCourierOrder(page: Page, guestEmail?: string) {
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
}

// Places an order paid through the mock operator; ends on the paid order page.
export async function payForOrder(page: Page, guestEmail?: string) {
  await fillCourierOrder(page, guestEmail);
  await page.getByRole("radio", { name: /Płatność online/ }).check();
  await page.getByRole("checkbox", { name: /Akceptuję regulamin/ }).check();
  await page.getByRole("button", { name: "Zamawiam i płacę" }).filter({ visible: true }).click();
  await expect(page).toHaveURL(/\/dev\/platnosc\/mock_/);
  await page.getByRole("button", { name: "Płatność udana" }).click();
  await expect(page).toHaveURL(orderPage);
  await expect(page.getByText("Płatność otrzymana. Dziękujemy!")).toBeVisible();
}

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

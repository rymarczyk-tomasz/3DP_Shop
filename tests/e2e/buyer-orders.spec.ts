import "dotenv/config";
import { expect, type Page, test } from "@playwright/test";
import { newEmail } from "./accounts";
import { acceptAndOrder, fillCourierOrder, orderPage, payForOrder } from "./checkout-steps";
import { expectEmail, findMessages, linkIn } from "./mailpit";
import { expectAccessible, expectNoSidewaysScroll } from "./page-checks";
import { resetAuthRateLimits } from "./rate-limits";

// Stage 14c-1: what a guest can do with an order without an account. Runs in every project.

test.beforeEach(async ({ page }) => {
  await resetAuthRateLimits();
  await page.emulateMedia({ reducedMotion: "reduce" });
});

async function orderNumber(page: Page): Promise<string> {
  const heading = await page.getByRole("heading", { level: 1 }).textContent();
  return /\d+/.exec(heading ?? "")?.[0] ?? "";
}

async function askForLink(page: Page, number: string, email: string) {
  await page.getByLabel("Numer zamówienia").fill(number);
  await page.getByLabel("E-mail z zamówienia").fill(email);
  await page.getByRole("button", { name: "Wyślij link" }).click();
}

const sameAnswer = /Jeśli mamy takie zamówienie z tym adresem e-mail/;

test("a guest finds an unpaid order again and cancels it", async ({ page }) => {
  test.setTimeout(90_000);
  const email = newEmail("anuluj");
  await fillCourierOrder(page, email);
  await page.getByRole("radio", { name: /Przelew tradycyjny/ }).check();
  await acceptAndOrder(page);
  await expect(page).toHaveURL(orderPage);
  await expect(page.getByText("Dziękujemy za zamówienie!")).toBeVisible();
  await expect(page.getByRole("list", { name: "Postęp zamówienia" })).toBeVisible();
  const url = page.url();
  const number = await orderNumber(page);

  await page.goto("/");
  await page.getByRole("contentinfo").getByRole("link", { name: "Znajdź zamówienie" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Znajdź zamówienie");
  // Another address gets the same answer and no message.
  const stranger = newEmail("obcy");
  await askForLink(page, number, stranger);
  await expect(page.getByText(sameAnswer)).toBeFocused();
  await page.reload();
  await askForLink(page, number, email);
  await expect(page.getByText(sameAnswer)).toBeVisible();
  const message = await expectEmail(email, `Link do zamówienia ${number} – 3DP`);
  expect(await findMessages(stranger)).toHaveLength(0);
  // The same link as before, not a new one.
  expect(await linkIn(message, "/zamowienie/")).toBe(url);

  await page.goto(url);
  await page.getByRole("button", { name: "Anuluj zamówienie" }).click();
  const dialog = page.getByRole("dialog", { name: "Anulować zamówienie?" });
  await expectAccessible(page, "cancel dialog");
  await dialog.getByRole("button", { name: "Tak, anuluj zamówienie" }).click();
  await expect(page.getByText("Zamówienie zostało anulowane.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Anuluj zamówienie" })).toHaveCount(0);
  await expect(page.getByText("Dziękujemy za zamówienie!")).toHaveCount(0);
  await expectEmail(email, `Zamówienie ${number} anulowane – 3DP`);
});

test("a failed payment is not thanked for, and the next attempt is", async ({ page }) => {
  test.setTimeout(90_000);
  await fillCourierOrder(page, newEmail("nieoplacone"));
  await page.getByRole("radio", { name: /Płatność online/ }).check();
  await acceptAndOrder(page);
  await expect(page).toHaveURL(/\/dev\/platnosc\/mock_/);
  await page.getByRole("button", { name: "Płatność odrzucona" }).click();
  await expect(page).toHaveURL(orderPage);
  await expect(page.getByText("Zamówienie jest zapisane, ale nie zostało opłacone.")).toBeVisible();
  await expect(page.getByText("Dziękujemy za zamówienie!")).toHaveCount(0);

  await page.getByRole("button", { name: "Zapłać ponownie" }).click();
  await expect(page).toHaveURL(/\/dev\/platnosc\/mock_/);
  await page.getByRole("button", { name: "Płatność udana" }).click();
  await expect(page).toHaveURL(orderPage);
  await expect(page.getByText("Dziękujemy za zamówienie!")).toBeVisible();
});

test("a guest withdraws from a paid order in two steps", async ({ page }) => {
  test.setTimeout(90_000);
  const email = newEmail("odstapienie");
  await payForOrder(page, email);
  const number = await orderNumber(page);

  await page.goto("/zwroty");
  await page.getByRole("main").getByRole("link", { name: "Odstąp od umowy" }).click();
  await askForLink(page, `#${number}`, email);
  await expect(page.getByText(sameAnswer)).toBeVisible();
  const message = await expectEmail(email, `Link do zamówienia ${number} – 3DP`);
  await page.goto(await linkIn(message, "/odstapienie"));

  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    `Odstąpienie od umowy: zamówienie ${number}`,
  );
  // The steps of the checkout belong to buying.
  await expect(page.getByRole("list", { name: "Etapy zamówienia" })).toHaveCount(0);
  await expectAccessible(page, "withdrawal form");
  await page.getByLabel(/^Ilość do zgłoszenia/).selectOption("1");
  await page.getByRole("button", { name: "Dalej" }).click();
  await expect(page.getByText("Odstępuję od umowy sprzedaży")).toBeVisible();
  await expect(page.getByText("Jan Testowy")).toBeVisible();
  // Back to correct it, and forward again.
  await page.getByRole("button", { name: "Popraw" }).click();
  await expect(page.getByLabel(/^Ilość do zgłoszenia/)).toBeFocused();
  await expect(page.getByLabel(/^Ilość do zgłoszenia/)).toHaveValue("1");
  await page.getByRole("button", { name: "Dalej" }).click();
  await expectAccessible(page, "withdrawal statement");
  await expectNoSidewaysScroll(page, "withdrawal statement");
  await page.getByRole("button", { name: "Potwierdź odstąpienie" }).click();
  await expect(page.getByText(/Przyjęliśmy zgłoszenie #\d+/)).toBeFocused();
  await expectEmail(email, new RegExp(`^Potwierdzenie zgłoszenia #\\d+ do zamówienia ${number}`));

  // Every piece is reported now, so the order no longer offers it.
  await page.getByRole("link", { name: "Wróć do zamówienia" }).click();
  await expect(page).toHaveURL(orderPage);
  await expect(page.getByRole("link", { name: "Zgłoś reklamację" })).toBeVisible();
  await expect(page.getByRole("main").getByRole("link", { name: "Odstąp od umowy" })).toHaveCount(
    0,
  );
});

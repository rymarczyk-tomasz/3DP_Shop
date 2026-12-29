import { expect, test } from "@playwright/test";
import { newEmail } from "./accounts";
import { acceptAndOrder, fillCourierOrder, orderPage } from "./checkout-steps";
import { expectEmail, findMessages, linkIn } from "./mailpit";
import { expectAccessible, expectNoSidewaysScroll } from "./page-checks";
import { resetAuthRateLimits } from "./rate-limits";

// The whole way of a guest: the box at the checkout, the confirmed address, and out again. Accounts,
// old links and limits are in tests/integration/newsletter.test.ts.

test.beforeEach(async ({ page }) => {
  await resetAuthRateLimits();
  await page.emulateMedia({ reducedMotion: "reduce" });
});

test("a guest signs up with a confirmed address and leaves with a link", async ({ page }) => {
  test.setTimeout(90_000);
  const email = newEmail("newsletter");
  await fillCourierOrder(page, email);
  await page.getByRole("radio", { name: /Przelew tradycyjny/ }).check();
  await expect(page.getByText(/Dopiero po potwierdzeniu adresu/)).toHaveCount(0);
  await page.getByRole("checkbox", { name: /newsletter/i }).check();
  await expect(page.getByText(/Dopiero po potwierdzeniu adresu/)).toBeVisible();
  await acceptAndOrder(page);
  await expect(page).toHaveURL(orderPage);

  const question = await expectEmail(email, "Potwierdź zapis na newsletter – 3DP");
  const response = await page.goto(await linkIn(question, "/newsletter/potwierdz/"));
  expect(response?.headers()).toMatchObject({
    "referrer-policy": "no-referrer",
    "x-robots-tag": expect.stringContaining("noindex"),
  });
  await expectAccessible(page, "confirmation");
  // Only the button signs up, so opening the page again still asks.
  await page.reload();
  await page.getByRole("button", { name: "Zapisz mnie" }).click();
  await expect(page.getByText(/Adres jest potwierdzony/)).toBeFocused();

  await page.goto("/");
  await page
    .getByRole("contentinfo")
    .getByRole("link", { name: /Rezygnacja z news/ })
    .click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Rezygnacja z newslettera");
  const field = page.getByLabel("E-mail", { exact: true });
  await field.fill("to nie adres");
  await page.getByRole("button", { name: "Wyślij link" }).click();
  await expect(field).toHaveAttribute("aria-invalid", "true");
  await field.fill(email);
  await page.getByRole("button", { name: "Wyślij link" }).click();
  await expect(page.getByText(/Jeśli ten adres jest zapisany/)).toBeFocused();

  const link = await linkIn(
    await expectEmail(email, "Link do wypisania z newslettera – 3DP"),
    "/newsletter/wypisz/",
  );
  await page.goto(link);
  await expectAccessible(page, "unsubscribe");
  await expectNoSidewaysScroll(page, "unsubscribe");
  await page.reload();
  await page.getByRole("button", { name: "Wypisz mnie" }).click();
  await expect(page.getByText(/nie dostanie już newslettera/)).toBeFocused();

  // Off the list now, so the same question brings the same answer and no e-mail.
  await page.goto("/newsletter");
  await page.getByLabel("E-mail", { exact: true }).fill(email);
  await page.getByRole("button", { name: "Wyślij link" }).click();
  await expect(page.getByText(/Jeśli ten adres jest zapisany/)).toBeVisible();
  const links = (await findMessages(email)).filter(({ Subject }) => Subject.includes("wypisania"));
  expect(links).toHaveLength(1);
});

test("a broken link says what to do", async ({ page }) => {
  await page.goto("/newsletter/wypisz/g.abc");
  await expect(page.getByText(/Ten link jest niepełny/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Wypisz mnie" })).toHaveCount(0);
  await page.getByRole("link", { name: "Poproś o nowy link" }).click();
  await expect(page).toHaveURL(/\/newsletter$/);
  await page.goto("/newsletter/potwierdz/abc");
  await expect(page.getByText(/Ten link wygasł albo został już użyty/)).toBeVisible();
});

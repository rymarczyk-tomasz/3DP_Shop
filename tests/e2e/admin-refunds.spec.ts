import { expect, test } from "@playwright/test";
import { addDeliveredOrder, addTransferOrder, signedInAdmin } from "./admin";
import { expectEmail, findMessages } from "./mailpit";
import { expectNoSidewaysScroll } from "./page-checks";
import { resetAuthRateLimits } from "./rate-limits";

// Stage 10c: a withdrawal from the dashboard tile to the refund, the rest of the order, and a
// bank transfer recorded by hand. One test, because every admin needs a fresh account with 2FA.

test.beforeEach(async () => {
  await resetAuthRateLimits();
});

test("admin settles a withdrawal and refunds orders", async ({ page }) => {
  test.slow();
  await page.setViewportSize({ width: 1440, height: 900 });
  await signedInAdmin(page, "admin-refunds");
  const order = await addDeliveredOrder();
  const transfer = await addTransferOrder();
  const { number, returnNumber, email } = order;
  const button = (name: string | RegExp) => page.getByRole("button", { name, exact: true });
  const dialog = page.getByRole("dialog");
  const badge = (status: string) =>
    page.getByRole("article").getByText(status, { exact: true }).first();

  try {
    await test.step("the dashboard leads to the request with the close deadline", async () => {
      await page.goto("/admin");
      await page.getByRole("link", { name: new RegExp(`^#${returnNumber} `) }).click();
      await expect(page).toHaveURL(new RegExp(`/admin/zwroty/${returnNumber}$`));
      await expect(page.getByText("Nie pasuje do szafy")).toBeVisible();
      await expect(button("Zwrot pieniędzy")).toBeHidden();
    });

    await test.step("the refund is held until the proof of sending", async () => {
      await button("Wstrzymaj zwrot do odesłania towaru").click();
      await expect(page.getByText("Zwrot wstrzymany", { exact: true })).toBeVisible();
      await button("Jest dowód odesłania").click();
      await expect(page.getByText(/^Klient pokazał dowód odesłania/)).toBeVisible();
    });

    await test.step("the request is accepted with a letter", async () => {
      await button("Uznaj zgłoszenie").click();
      await dialog.getByLabel("Wiadomość do klienta").fill("Dziękujemy, paczka jest w drodze.");
      await dialog.getByRole("button", { name: "Uznaj i wyślij e-mail" }).click();
      await expect(dialog).toBeHidden();
      await expect(page.getByText("Zgłoszenie uznane.")).toBeVisible();
    });

    await test.step("at 360 px its piece is refunded and the request is settled", async () => {
      await page.setViewportSize({ width: 360, height: 780 });
      await expectNoSidewaysScroll(page);
      await button("Zwrot pieniędzy").click();
      await expect(dialog.getByLabel(/^Ilość do zwrotu/)).toHaveValue("1");
      await expect(dialog.getByRole("status").first()).toContainText("59,99");
      const box = (await dialog.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(360);
      await dialog.getByRole("button", { name: /^Zwróć 59,99/ }).click();
      await expect(dialog).toBeHidden();
      await expect(page.getByText("Zwrot wykonany. Klient dostanie e-mail.")).toBeVisible();
      await expect(badge("Rozliczone")).toBeVisible();
      await expectEmail(email, `Zwrot pieniędzy do zamówienia ${number} – 3DP`);
    });

    await test.step("the rest of the order goes back with the delivery", async () => {
      await page.goto(`/admin/zamowienia/${number}`);
      await button("Zwrot pieniędzy").click();
      await expect(dialog.getByText("To zwróci całe zamówienie", { exact: false })).toBeVisible();
      await dialog.getByRole("button", { name: /^Zwróć 74,99/ }).click();
      await expect(dialog).toBeHidden();
      await expect(badge("Zwrócone")).toBeVisible();
      await expect(button("Zwrot pieniędzy")).toBeHidden();
      await expectNoSidewaysScroll(page);
      await expectEmail(email, `Zamówienie ${number} zwrócone – 3DP`);
    });

    await test.step("a bank transfer is recorded with its date and title", async () => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto(`/admin/zamowienia/${transfer.number}`);
      await expect(button("Zwrot pieniędzy")).toBeHidden();
      await button("Potwierdź przelew").click();
      await dialog.getByRole("button", { name: "Tak, wpłynęła cała kwota" }).click();
      await expect(dialog).toBeHidden();
      await button("Zwrot pieniędzy").click();
      await expect(dialog.getByLabel("Data przelewu")).not.toHaveValue("");
      await dialog.getByLabel("Numer albo tytuł przelewu (opcjonalnie)").fill("Zwrot 1/2026");
      await dialog.getByRole("button", { name: /^Zapisz zwrot 59,99/ }).click();
      await expect(dialog).toBeHidden();
      await expect(badge("Zwrócone")).toBeVisible();
      await expect(page.getByText("Przelew: Zwrot 1/2026")).toBeVisible();
      await expect(button("Rozpocznij realizację")).toBeHidden();
      await expectEmail(transfer.email, `Zamówienie ${transfer.number} zwrócone – 3DP`);
    });

    await test.step("the settled request is on the closed tab", async () => {
      await page.goto("/admin/zwroty");
      await page.getByRole("link", { name: /^Zamknięte/ }).click();
      await expect(
        page.getByRole("link", { name: `Otwórz zgłoszenie ${returnNumber}` }),
      ).toBeVisible();
    });

    // The decision and one e-mail per refund.
    expect(await findMessages(email)).toHaveLength(3);
  } finally {
    await order.remove();
    await transfer.remove();
  }
});

import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { addTransferOrder, signedInAdmin } from "./admin";
import { expectEmail, findMessages } from "./mailpit";
import { resetAuthRateLimits } from "./rate-limits";

// Stage 10b-2: one order from the bank transfer to the delivered parcel, and one cancelled. One
// test, because every admin needs a fresh account with 2FA. Runs in every project.

test.beforeEach(async () => {
  await resetAuthRateLimits();
});

test("admin takes an order from the transfer to the delivery and cancels another", async ({
  page,
}) => {
  test.slow();
  await page.setViewportSize({ width: 1440, height: 900 });
  await signedInAdmin(page, "admin-actions");
  const order = await addTransferOrder();
  const unwanted = await addTransferOrder();
  const { number, email } = order;
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const dialog = page.getByRole("dialog");
  const badge = (status: string) => page.getByRole("article").getByText(status, { exact: true });
  const noSidewaysScroll = () =>
    page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    );

  try {
    await test.step("a failed e-mail is sent again", async () => {
      await page.goto(`/admin/zamowienia/${number}`);
      await button("Wyślij ponownie: Potwierdzenie zamówienia").click();
      await expect(page.getByText("E-mail wysłany.")).toBeVisible();
      await expect(page.getByRole("heading", { name: "Nieudane e-maile" })).toBeHidden();
      await expectEmail(email, `Potwierdzenie zamówienia ${number} – 3DP`);
    });

    await test.step("the transfer is confirmed in a dialog and the menu counts the order", async () => {
      await expect(button("Nadaj paczkę")).toBeHidden();
      await button("Potwierdź przelew").click();
      await expect(dialog).toContainText("59,99");
      await dialog.getByRole("button", { name: "Tak, wpłynęła cała kwota" }).click();
      await expect(dialog).toBeHidden();
      await expect(page.getByText("Przelew potwierdzony.")).toBeVisible();
      await expect(badge("Opłacone")).toBeVisible();
      await expect(button("Potwierdź przelew")).toBeHidden();
      await expectEmail(email, `Zamówienie ${number} opłacone – 3DP`);
      // Other tests may pay orders too, so the menu is compared with the tab of the same page.
      const tab = page
        .getByRole("navigation", { name: "Status zamówień" })
        .getByRole("link", { name: /^Opłacone/ });
      const count = /\d+/.exec(await tab.innerText())?.[0];
      await expect(
        page
          .getByRole("navigation", { name: "Menu panelu" })
          .getByRole("link", { name: /^Zamówienia/ }),
      ).toContainText(String(count));
    });

    await test.step("the work starts and the customer learns about it", async () => {
      await button("Rozpocznij realizację").click();
      await expect(badge("W realizacji")).toBeVisible();
      await expectEmail(email, `Zamówienie ${number} w realizacji – 3DP`);
    });

    await test.step("the parcel is sent and its label downloads", async () => {
      await button("Nadaj paczkę").click();
      await expect(dialog).toContainText("Paczkomat MCK01A");
      await dialog.getByRole("button", { name: "Nadaj paczkę" }).click();
      await expect(dialog).toBeHidden();
      await expect(badge("Wysłane")).toBeVisible();
      await expect(page.getByText(/^MOCK\d+$/)).toBeVisible();
      await expectEmail(email, `Zamówienie ${number} wysłane – 3DP`);

      const download = page.waitForEvent("download");
      await button("Pobierz etykietę").click();
      const file = await download;
      expect(file.suggestedFilename()).toBe(`etykieta-${number}.pdf`);
      expect((await readFile(await file.path())).subarray(0, 4).toString()).toBe("%PDF");
      // The switch of the mock parcel exists only in development; this is a production build.
      await expect(page.getByText("Przesyłka testowa")).toHaveCount(0);
    });

    await test.step("the parcel is marked as delivered", async () => {
      await button("Oznacz jako dostarczone").click();
      await dialog.getByRole("button", { name: "Tak, dostarczona" }).click();
      await expect(badge("Dostarczone")).toBeVisible();
      await expect(page.getByText("Status: Dostarczone")).toBeVisible();
    });

    await test.step("at 360 px a message goes to the customer with a copy to the owner", async () => {
      await page.setViewportSize({ width: 360, height: 780 });
      expect(await noSidewaysScroll()).toBe(true);
      await button("Napisz do klienta").click();
      await dialog.getByLabel("Treść wiadomości").fill("Paczka dotarła?\nPozdrawiamy");
      const box = (await dialog.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(360);
      await dialog.getByRole("button", { name: "Wyślij" }).click();
      await expect(page.getByText("Wiadomość wysłana.")).toBeVisible();
      await expectEmail(email, `Wiadomość w sprawie zamówienia ${number} – 3DP`);
      await expectEmail(
        "e2e-admin@example.com",
        `[3DP] Kopia wiadomości do klienta: zamówienie ${number}`,
      );
    });

    await test.step("another order is cancelled", async () => {
      await page.goto(`/admin/zamowienia/${unwanted.number}`);
      await button("Anuluj zamówienie").click();
      await expect(dialog).toContainText("sprawdź na koncie");
      await dialog.getByRole("button", { name: "Anuluj zamówienie" }).click();
      await expect(dialog).toBeHidden();
      await expect(badge("Anulowane")).toBeVisible();
      await expectEmail(unwanted.email, `Zamówienie ${unwanted.number} anulowane – 3DP`);
      // A transfer that comes late can still be confirmed.
      await expect(button("Potwierdź przelew")).toBeVisible();
      expect(await noSidewaysScroll()).toBe(true);
    });

    // Placed, paid, in progress, sent and the message: nothing twice, nothing on delivery.
    expect(await findMessages(email)).toHaveLength(5);
  } finally {
    await order.remove();
    await unwanted.remove();
  }
});

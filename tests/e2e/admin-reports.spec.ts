import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { addDeliveredOrder, runOnE2eDatabase, signedInAdmin } from "./admin";
import { expectNoSidewaysScroll } from "./page-checks";
import { resetAuthRateLimits } from "./rate-limits";

// Stage 12d: the reports of a period and their CSV files. One test, because every admin needs a
// fresh account with 2FA.

test.beforeEach(async () => {
  await resetAuthRateLimits();
});

test("the admin reads the reports of a period and downloads them", async ({ page }) => {
  test.slow();
  await page.setViewportSize({ width: 1440, height: 900 });
  await signedInAdmin(page, "admin-reports");
  const order = await addDeliveredOrder();
  // A day of its own, so orders of other tests and projects stay out: 2 × 59,99 zł with a code of
  // 10,00 zł and the delivery for 15,00 zł, and one piece given back.
  const month = `20${Math.floor(Math.random() * 10) + 10}-${String(Math.floor(Math.random() * 12) + 1).padStart(2, "0")}`;
  const day = `${month}-${String(Math.floor(Math.random() * 28) + 1).padStart(2, "0")}`;
  const product = `Organizer Konstantynopolitańczykiewiczowski ${randomUUID().slice(0, 8)}`;
  try {
    await runOnE2eDatabase(
      `UPDATE "Order" SET "paidAt" = $2::timestamp, "discountCode" = 'RAPORT-E2E',
         "discountGross" = 1000, "totalGross" = 12498 WHERE "id" = $1`,
      [order.id, `${day} 12:00`],
    );
    await runOnE2eDatabase(
      `UPDATE "OrderItem" SET "name" = $2, "lineDiscountGross" = 1000, "lineTotalGross" = 10998
       WHERE "orderId" = $1`,
      [order.id, product],
    );
    await runOnE2eDatabase(
      `INSERT INTO "Refund" ("id", "orderId", "paymentId", "amountGross", "items", "status",
         "settledAt")
       VALUES ($1 || '-refund', $1, $1 || '-payment', 5499, $2, 'SUCCEEDED', $3::timestamp)`,
      [
        order.id,
        JSON.stringify([{ orderItemId: `${order.id}-item`, quantity: 1, amountGross: 5499 }]),
        `${day} 15:00`,
      ],
    );

    await test.step("the menu opens the last 30 days", async () => {
      await page
        .getByRole("navigation", { name: "Menu panelu" })
        .getByRole("link", { name: "Raporty" })
        .click();
      await expect(page.getByRole("heading", { level: 1, name: "Raporty" })).toBeVisible();
      await expect(page.getByRole("link", { name: "30 dni", exact: true })).toHaveAttribute(
        "aria-current",
        "page",
      );
    });

    await test.step("the form shows another period", async () => {
      await page.getByLabel("Od", { exact: true }).fill(day);
      await page.getByLabel("Do", { exact: true }).fill(day);
      await page.getByRole("button", { name: "Pokaż" }).click();
      await expect(page).toHaveURL(new RegExp(`/admin/raporty\\?od=${day}&do=${day}$`));

      const products = page.getByRole("table", { name: /^Produkty od najczęściej/ });
      const row = products.getByRole("row").filter({ hasText: product });
      await expect(row.getByRole("cell")).toHaveText([/2$/, /1$/, /109,98/, /54,99/, /54,99/]);
      await expect(
        page.getByText(/^Produkty 54,99.*dostawa 15,00.*sprzedaż po zwrotach 69,99/),
      ).toBeVisible();
      const codes = page.getByRole("table", { name: /według kodu rabatowego$/ });
      await expect(
        codes.getByRole("row").filter({ hasText: "RAPORT-E2E" }).getByRole("cell"),
      ).toHaveText([/1$/, /10,00/, /124,98/, /54,99/, /69,99/]);
      // The chart says the same to a screen reader.
      const chart = page.getByRole("table", { name: /^Sprzedaż w wybranym okresie/ });
      await expect(chart.getByRole("cell")).toHaveText(/69,99/);
    });

    await test.step("a report downloads as a CSV file", async () => {
      const buttons = page.getByRole("button", { name: "Pobierz CSV" });
      await expect(buttons).toHaveCount(3);
      const download = page.waitForEvent("download");
      await buttons.nth(1).click();
      const file = await download;
      expect(file.suggestedFilename()).toBe(`raport-produkty-${day}_${day}.csv`);
      const csv = await readFile(await file.path(), "utf8");
      expect(csv).toContain(`${product};E2E-ACTIONS;2;1;109,98;54,99;54,99`);
      expect(csv).not.toContain(order.email);
    });

    await test.step("at 360 px the tables become cards and nothing scrolls sideways", async () => {
      await page.setViewportSize({ width: 360, height: 780 });
      await expect(page.getByText(product)).toBeVisible();
      await expectNoSidewaysScroll(page);
      // The most bars, with the widest labels.
      await page.goto("/admin/raporty?od=2010-01-01&do=2012-12-31");
      await expect(page.getByRole("table", { name: /^Sprzedaż w wybranym/ })).toBeAttached();
      await expectNoSidewaysScroll(page);
    });

    await test.step("a period that makes no sense is explained", async () => {
      await page.goto("/admin/raporty?od=2012-02-01&do=2012-01-01");
      await expect(page.getByText("Nie można pokazać tego okresu.")).toBeVisible();
    });
  } finally {
    await order.remove();
  }
});

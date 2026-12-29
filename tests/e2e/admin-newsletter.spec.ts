import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { runOnE2eDatabase, signedInAdmin } from "./admin";
import { expectNoSidewaysScroll } from "./page-checks";
import { resetAuthRateLimits } from "./rate-limits";

// Stage 14d: the subscribers in the panel and the file for the mailing program. Who is on the list
// is tested in tests/integration/admin-newsletter.test.ts. Runs in every project; the viewport is
// set here.

test.beforeEach(async () => {
  await resetAuthRateLimits();
});

test("admin finds a subscriber and exports the list with links to leave it", async ({
  page,
  browser,
}) => {
  test.slow();
  await page.setViewportSize({ width: 1440, height: 900 });
  await signedInAdmin(page, "admin-newsletter");
  // The real pseudonym needs the key of the app, so the row is found by the address.
  const id = `e2e-list-${randomUUID()}`;
  const email = `zapisany.${randomUUID()}@example.com`;
  await runOnE2eDatabase(
    `INSERT INTO "NewsletterSubscriber" ("id", "email", "emailHmac", "confirmedAt", "requestedAt",
       "updatedAt") VALUES ($1, $2, $1, now(), now(), now())`,
    [id, email],
  );

  try {
    await page
      .getByRole("navigation", { name: "Menu panelu" })
      .getByRole("link", { name: "Newsletter" })
      .click();
    await expect(page).toHaveURL(/\/admin\/newsletter$/);
    await expect(page.getByText(/Pobierz nowy plik przed każdą wysyłką/)).toBeVisible();
    await expect(page.getByRole("table", { name: "Adresy zapisane na newsletter" })).toBeVisible();

    // A phrase typed before the page is interactive is lost; the button to clear it says it is not.
    await expect(async () => {
      const search = page.getByRole("searchbox", { name: "Szukaj adresu" });
      await search.fill("");
      await search.fill(email);
      await expect(page.getByRole("button", { name: "Wyczyść wyszukiwanie" })).toBeVisible({
        timeout: 1000,
      });
    }).toPass();
    await page.getByRole("button", { name: "Szukaj", exact: true }).click();
    await expect(page.getByText("Znaleziono: 1")).toBeVisible();
    await expect(page.getByRole("row", { name: email })).toContainText(
      "potwierdzenie adresu e-mail",
    );
    expect(page.url()).not.toContain("zapisany");

    const waiting = page.waitForEvent("download");
    await page.getByRole("button", { name: "Pobierz listę (CSV)" }).click();
    const download = await waiting;
    expect(download.suggestedFilename()).toMatch(/^newsletter-\d{4}-\d\d-\d\d\.csv$/);
    const csv = await readFile(await download.path(), "utf8");
    expect(csv.split("\r\n")[0]).toBe("\uFEFFE-mail;Data zgody;Skąd zgoda;Link wypisania");
    const link = csv
      .split("\r\n")
      .find((line) => line.startsWith(`${email};`))
      ?.split(";")
      .at(-1);
    expect(link).toMatch(/^https:\/\/localhost:3100\/newsletter\/wypisz\//);

    for (const width of [768, 360]) {
      await page.setViewportSize({ width, height: 780 });
      await expectNoSidewaysScroll(page, `the newsletter at ${width} px`);
    }

    await test.step("the link takes the address off the list, without signing in", async () => {
      const subscriber = await browser.newPage();
      await subscriber.goto(link!);
      await subscriber.getByRole("main").getByRole("button").click();
      await expect(subscriber.getByRole("status")).toBeVisible();
      await subscriber.close();
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.getByRole("button", { name: "Szukaj", exact: true }).click();
      await expect(page.getByText("Nic nie znaleziono.")).toBeVisible();
    });
  } finally {
    await runOnE2eDatabase(`DELETE FROM "NewsletterSubscriber" WHERE "id" = $1`, [id]);
  }
});

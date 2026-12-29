import { randomBytes } from "node:crypto";
import { expect, type Page, test } from "@playwright/test";
import sharp from "sharp";
import { runOnE2eDatabase, signedInAdmin, testPhoto } from "./admin";
import { expectEmail } from "./mailpit";
import { expectNoSidewaysScroll } from "./page-checks";
import { resetAuthRateLimits } from "./rate-limits";

// Stage 12c: a question about a custom order, from the form of the shop to the reply. Limits,
// refused files and retention are in tests/integration/inquiries.test.ts.

// Noise does not compress: about 7 MB each, so two of them pass the 10 MB that Next.js allows
// elsewhere.
const heavyPhoto = async (name: string) => ({
  name,
  mimeType: "image/png",
  buffer: await sharp(randomBytes(1700 * 1400 * 3), {
    raw: { width: 1700, height: 1400, channels: 3 },
  })
    .png()
    .toBuffer(),
});

// Playwright's WebKit sometimes pauses for about 20 s while it reads a heavy photo. It keeps the
// connection meanwhile, so the next action would wait in line and miss its time limit.
async function photosLoaded(page: Page) {
  const photos = page.getByRole("img", { name: /^Zdjęcie \d od klienta$/ });
  await expect(photos).toHaveCount(4);
  for (const photo of await photos.all()) {
    await photo.scrollIntoViewIfNeeded();
    await expect
      .poll(() => photo.evaluate((image: HTMLImageElement) => image.naturalWidth), {
        timeout: 30_000,
      })
      .toBeGreaterThan(0);
  }
}

test.beforeEach(async () => {
  await resetAuthRateLimits();
});

test("customer asks with photos, the admin answers and deletes", async ({ page, browser }) => {
  test.setTimeout(150_000);
  const email =
    `zapytanie-${test.info().project.name.replace(/\W+/g, "-")}-${Date.now()}@example.com`.toLowerCase();
  let number = "";

  try {
    await test.step("the form checks the answers and sends the photos", async () => {
      await page.goto("/na-zamowienie");
      await expect(page.getByRole("heading", { level: 1, name: "Na zamówienie" })).toBeVisible();
      await expectNoSidewaysScroll(page);
      await page.getByRole("button", { name: "Wyślij zapytanie" }).click();
      await expect(page.getByText("Opisz, czego potrzebujesz")).toBeVisible();

      await page.getByLabel("Opis potrzeby").fill("Uchwyt na cztery magazynki, 20 x 30 cm.");
      await page.getByLabel("Co chcesz przechowywać").fill("4 magazynki");
      await page.getByLabel("E-mail", { exact: true }).fill(email);
      await page
        .locator('input[type="file"]')
        .setInputFiles([
          await testPhoto("szafa.png", "#2288ee"),
          { name: "opis.png", mimeType: "image/png", buffer: Buffer.from("to nie jest zdjęcie") },
          await testPhoto("szkic.png", "#ee8822"),
          await heavyPhoto("telefon-1.png"),
          await heavyPhoto("telefon-2.png"),
        ]);
      await page.getByRole("button", { name: "Wyślij zapytanie" }).click();
      await expect(page.getByText("opis.png: To nie jest zdjęcie")).toBeVisible();
      await page.getByRole("button", { name: "Usuń zdjęcie opis.png" }).click();
      await expectNoSidewaysScroll(page);
      await page.getByRole("button", { name: "Wyślij zapytanie" }).click();
      const sent = page.getByText(/mamy Twoje zapytanie nr \d+/);
      await expect(sent).toBeVisible();
      number = /nr (\d+)/.exec((await sent.textContent()) ?? "")![1]!;
    });

    await test.step("the panel shows the inquiry and its photos", async () => {
      await signedInAdmin(page, "admin-inquiries");
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto("/admin/zapytania?status=nowe");
      await page.getByRole("link", { name: `Otwórz zapytanie ${number}`, exact: true }).click();
      await expect(
        page.getByRole("heading", { level: 1, name: `Zapytanie #${number}` }),
      ).toBeVisible();
      await photosLoaded(page);
      const photo = page.getByRole("img", { name: "Zdjęcie 2 od klienta" });
      await photo.scrollIntoViewIfNeeded();
      await expect
        .poll(() => photo.evaluate((image: HTMLImageElement) => image.naturalWidth))
        .toBe(800);

      // Nobody else gets the photo, not even through the image optimizer.
      const address = (await photo.getAttribute("src"))!;
      const stranger = await browser.newContext();
      expect((await stranger.request.get(address)).status()).toBe(401);
      expect(
        (await page.request.get(`/_next/image?url=${encodeURIComponent(address)}&w=640&q=75`)).ok(),
      ).toBe(false);
      await stranger.close();
    });

    await test.step("the reply goes out and changes the status", async () => {
      await page.setViewportSize({ width: 360, height: 780 });
      await expectNoSidewaysScroll(page);
      await page.getByRole("button", { name: "Odpowiedz e-mailem" }).click();
      const dialog = page.getByRole("dialog");
      await dialog.getByLabel("Wiadomość").fill("Dzień dobry, wycena to 120 zł.");
      await expectNoSidewaysScroll(page);
      await dialog.getByRole("button", { name: "Wyślij", exact: true }).click();
      await expect(page.getByText("Odpowiedź wysłana.")).toBeVisible();
      await expect(page.getByLabel("Status", { exact: true })).toHaveValue("QUOTE_SENT");
      await expectEmail(email, `Odpowiedź na zapytanie ${number} – 3DP`);
    });

    await test.step("the note is kept", async () => {
      await page.getByLabel("Notatka wewnętrzna").fill("Oddzwonić w piątek");
      await page.getByRole("button", { name: "Zapisz", exact: true }).click();
      await expect(page.getByText("Zapisane.")).toBeVisible();
      await page.reload();
      await expect(page.getByLabel("Notatka wewnętrzna")).toHaveValue("Oddzwonić w piątek");
      await photosLoaded(page);
    });

    await test.step("deleting takes the inquiry away", async () => {
      const address = page.url();
      await page.getByRole("button", { name: "Usuń zapytanie" }).click();
      await page.getByRole("dialog").getByRole("button", { name: "Usuń na zawsze" }).click();
      await expect(page).toHaveURL(/\/admin\/zapytania\?status=nowe$/);
      expect((await page.goto(address))?.status()).toBe(404);
    });
  } finally {
    await runOnE2eDatabase(`DELETE FROM "CustomRequest" WHERE "email" = $1`, [email]);
  }
});

test("without JavaScript the answers never reach the address", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto("/na-zamowienie");
  await page.getByLabel("E-mail", { exact: true }).fill("klient@example.com");
  await page.getByRole("button", { name: "Wyślij zapytanie" }).click();
  await expect(page).toHaveURL(/\/na-zamowienie$/);
  await context.close();
});

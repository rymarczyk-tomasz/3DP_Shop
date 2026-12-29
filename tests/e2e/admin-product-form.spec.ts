import { randomUUID } from "node:crypto";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { addProduct, removeProductOf, signedInAdmin, testPhoto } from "./admin";
import { expectNoSidewaysScroll } from "./page-checks";
import { resetAuthRateLimits } from "./rate-limits";

// Stage 11b-2: a product added and edited in the panel, checked in the shop right after. One
// test, because every admin needs a fresh account with 2FA. Runs in every project; the viewport
// is set here.

test.beforeEach(async () => {
  await resetAuthRateLimits();
});

const save = async (page: Page, notice: string) => {
  await page.getByRole("button", { name: "Zapisz zmiany" }).click();
  await expect(page.getByRole("status").filter({ hasText: notice })).toBeVisible();
};

const altOf = (photos: Locator, index: number) =>
  photos.nth(index).getByRole("textbox", { name: "Opis zdjęcia" });

test("admin adds a product and edits it", async ({ page, context }) => {
  // The whole form in one go takes WebKit about 90 seconds here, all of it steady work.
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await signedInAdmin(page, "admin-product-form");
  const code = randomUUID().slice(0, 8);
  const sku = `E2E-${code.toUpperCase()}`;
  const name = `Łatwy uchwyt ${code}`;
  const slug = `latwy-uchwyt-${code}`;
  const other = await addProduct();
  const shop = await context.newPage();
  const photos = page.getByRole("listitem", { name: /^Zdjęcie \d+$/ });
  const editor = page.getByRole("textbox", { name: "Opis", exact: true });

  try {
    await test.step("an empty form says what is missing", async () => {
      await page.goto("/admin/produkty");
      await page.getByRole("link", { name: "Dodaj produkt" }).click();
      await expect(page).toHaveURL(/\/admin\/produkty\/nowy$/);
      await expect(editor).toBeVisible();
      await page.getByRole("button", { name: "Dodaj produkt" }).click();
      await expect(page.getByText("Podaj nazwę produktu.")).toBeVisible();
      await expect(page.getByLabel("Nazwa produktu")).toBeFocused();
      await expect(editor).toHaveAccessibleDescription("Napisz opis produktu.");
    });

    await test.step("a filled form lands in the shop", async () => {
      await page.getByLabel("Nazwa produktu").fill(name);
      await expect(page.getByText(`/produkt/${slug}`)).toBeVisible();
      await editor.click();
      await page.keyboard.type("Trzyma ");
      await page.getByRole("button", { name: "Pogrubienie" }).click();
      await page.keyboard.type("mocno");
      await expect(editor.locator("strong")).toHaveText("mocno");

      await page
        .locator('input[type="file"]')
        .setInputFiles([await testPhoto("a.png", "#2288ee"), await testPhoto("b.png", "#ee8822")]);
      await expect(photos).toHaveCount(2);
      await page.locator('input[type="file"]').setInputFiles({
        name: "wirus.png",
        mimeType: "image/png",
        buffer: Buffer.from("<svg onload=alert(1)>"),
      });
      await expect(page.getByText("wirus.png: To nie jest zdjęcie")).toBeVisible();
      await expect(photos).toHaveCount(2);
      await altOf(photos, 0).fill("Niebieski");
      await altOf(photos, 1).fill("Pomarańczowy");

      await page.getByLabel("Status").selectOption({ label: "Widoczny w sklepie" });
      await page.getByLabel("Kategoria").selectOption({ label: "Organizery" });
      await page.getByLabel("Cena brutto (zł)").fill("59,99");
      await page.getByLabel("SKU").fill(sku);
      await page.getByRole("radio", { name: /Na zamówienie/ }).check();
      await page.getByLabel("Wysyłka w ciągu (dni)").fill("5");
      await expect(page.getByText(/Ten produkt nie ma ostrzeżeń/)).toBeVisible();
      await page.getByLabel("Ostrzeżenia").fill("Pierwsze ostrzeżenie.\nDrugie ostrzeżenie.");
      await expect(page.getByText(/Ten produkt nie ma ostrzeżeń/)).toHaveCount(0);
      await page.getByRole("button", { name: "Dodaj pytanie" }).click();
      await page.getByLabel("Pytanie", { exact: true }).fill("Czy pasuje do szafy?");
      await page.getByLabel("Odpowiedź").fill("Tak.");
      await page.getByRole("button", { name: "Dodaj produkt" }).click();
      await expect(page.getByRole("status").filter({ hasText: "Dodano produkt." })).toBeVisible();
      await expect(page.getByRole("heading", { level: 1, name: "Edytuj produkt" })).toBeVisible();

      await shop.goto(`/produkt/${slug}`);
      await expect(shop.getByRole("heading", { level: 1, name })).toBeVisible();
      await expect(shop.locator("strong", { hasText: "mocno" })).toBeVisible();
      await expect(shop.getByRole("img", { name: "Niebieski" })).toBeVisible();
      await expect(shop.getByText("Na zamówienie: wysyłka w 5 dni")).toBeVisible();
      await expect(shop.getByText("Czy pasuje do szafy?")).toBeVisible();
      await expect(shop.getByText("Pierwsze ostrzeżenie. Drugie ostrzeżenie.")).toBeVisible();
      await expect(shop.getByText("Bezpieczne używanie i montaż")).toHaveCount(0);
    });

    await test.step("photos are sorted with the keyboard, the mouse and the buttons", async () => {
      const handle = page.getByRole("button", { name: "Przesuń zdjęcie 2", exact: true });
      await handle.focus();
      await page.keyboard.press("Space");
      await expect(page.getByText("Podniesiono zdjęcie 2.")).toBeAttached();
      await page.keyboard.press("ArrowLeft");
      await expect(page.getByText("Zdjęcie jest na miejscu 1.")).toBeAttached();
      await page.keyboard.press("Space");
      await expect(altOf(photos, 0)).toHaveValue("Pomarańczowy");

      const from = (await handle.boundingBox())!;
      const to = (await photos.first().boundingBox())!;
      await page.mouse.move(from.x + 10, from.y + 10);
      await page.mouse.down();
      await page.mouse.move(from.x - 20, from.y + 10, { steps: 4 });
      await page.mouse.move(to.x + to.width / 4, to.y + to.height / 2, { steps: 12 });
      await page.mouse.up();
      await expect(altOf(photos, 0)).toHaveValue("Niebieski");

      // dnd-kit swallows clicks for 50 ms after a drop, so the drop itself clicks nothing.
      await page.waitForTimeout(100);
      await page.getByRole("button", { name: "Ustaw zdjęcie 2 jako główne" }).click();
      const mainHandle = page.getByRole("button", { name: "Przesuń zdjęcie 1", exact: true });
      await expect(mainHandle).toBeFocused();
      await expect(altOf(photos, 0)).toHaveValue("Pomarańczowy");
      await expect(page.getByText("Niezapisane zmiany")).toBeVisible();
      await save(page, "Zapisano zmiany.");
      await shop.reload();
      await expect(shop.getByRole("img", { name: "Pomarańczowy" })).toBeVisible();
    });

    await test.step("a promotion shows the lowest price before the save and in the shop", async () => {
      await page.getByRole("switch", { name: "Cena promocyjna" }).click();
      await page.getByLabel("Cena w promocji (zł)").fill("65");
      await page.getByRole("button", { name: "Zapisz zmiany" }).click();
      await expect(page.getByText("Cena w promocji musi być niższa od zwykłej.")).toBeVisible();
      await page.getByLabel("Cena w promocji (zł)").fill("49,99");
      await expect(page.getByText(/Najniższa cena z 30 dni \(Omnibus\): 59,99.zł/)).toBeVisible();
      await save(page, "Zapisano zmiany.");
      await shop.reload();
      await expect(shop.getByText("49,99 zł").first()).toBeVisible();
      await expect(shop.getByText(/Najniższa cena z 30 dni.*59,99.zł/)).toBeVisible();
    });

    await test.step("nothing can be typed while a save runs", async () => {
      let answer = () => {};
      const held = new Promise<void>((resolve) => (answer = resolve));
      await page.route("**/admin/produkty/**", async (route) => {
        if (route.request().method() === "POST") await held;
        await route.continue();
      });
      const material = page.getByLabel("Materiał");
      await material.fill("PETG");
      await material.press("Enter");
      await expect(page.getByRole("button", { name: "Zapisywanie…" })).toBeDisabled();
      await page.keyboard.type("abc");
      answer();
      await expect(page.getByRole("status").filter({ hasText: "Zapisano zmiany." })).toBeVisible();
      await page.unroute("**/admin/produkty/**");
      await expect(material).toBeFocused();
      await expect(material).toHaveValue("PETG");

      const question = page.getByLabel("Pytanie", { exact: true });
      await question.fill("Czy pasuje do sejfu?");
      await question.press("Enter");
      await expect(page.getByRole("status").filter({ hasText: "Zapisano zmiany." })).toBeVisible();
      await expect(question).toBeFocused();
    });

    await test.step("a changed address redirects and a taken one is refused", async () => {
      const address = page.getByLabel("Adres w sklepie");
      await address.fill(other.slug);
      await page.getByRole("button", { name: "Zapisz zmiany" }).click();
      await expect(page.getByText("Ten adres ma już inny produkt.")).toBeVisible();
      await expect(address).toBeFocused();
      await address.fill(`${slug}-nowy`);
      await save(page, "Zapisano zmiany.");
      await shop.goto(`/produkt/${slug}`);
      await expect(shop).toHaveURL(new RegExp(`/produkt/${slug}-nowy$`));
    });

    await test.step("a form opened earlier in another tab does not overwrite a save", async () => {
      const tab = await context.newPage();
      await tab.goto(page.url());
      await expect(tab.getByLabel("Kolor")).toBeVisible();
      await page.getByLabel("Kolor").fill("Czarny");
      await save(page, "Zapisano zmiany.");
      await tab.getByLabel("Kolor").fill("Biały");
      await tab.getByRole("button", { name: "Zapisz zmiany" }).click();
      await expect(tab.getByRole("alert").filter({ hasText: "w innej karcie" })).toBeVisible();
      tab.on("dialog", (dialog) => void dialog.accept());
      await tab.getByRole("button", { name: "Wczytaj zapisaną wersję" }).click();
      await expect(tab.getByLabel("Kolor")).toHaveValue("Czarny");
      await tab.close();
    });

    await test.step("at every width the form fits and can be saved", async () => {
      for (const width of [1280, 768, 360]) {
        await page.setViewportSize({ width, height: 780 });
        await expectNoSidewaysScroll(page, `the form at ${width} px`);
        await expect(page.getByRole("button", { name: "Zapisz zmiany" })).toBeInViewport();
      }
    });

    await test.step("a deleted product can be brought back on the same page", async () => {
      await page.getByRole("button", { name: "Usuń produkt" }).click();
      await expect(page.getByText("Ten produkt jest usunięty.")).toBeVisible();
      await page.getByRole("button", { name: "Przywróć produkt" }).click();
      await expect(page.getByLabel("Nazwa produktu")).toHaveValue(name);
    });
  } finally {
    await other.remove();
    await removeProductOf(page);
  }
});

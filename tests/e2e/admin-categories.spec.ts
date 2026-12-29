import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { removeCategories, signedInAdmin, testPhoto } from "./admin";
import { expectNoSidewaysScroll } from "./page-checks";
import { resetAuthRateLimits } from "./rate-limits";

// Stage 11c: a category added, edited, moved and deleted in the panel, checked in the shop right
// after. One test, because every admin needs a fresh account with 2FA. The category stays out of
// the menu, which other specs read at the same time. Runs in every project; the viewport is set
// here.

test.beforeEach(async () => {
  await resetAuthRateLimits();
});

const saved = async (page: Page) => {
  await page.getByRole("button", { name: "Zapisz zmiany" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Zapisano zmiany." })).toBeVisible();
};

test("admin manages a category", async ({ page, context }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await signedInAdmin(page, "admin-categories");
  const code = randomUUID().slice(0, 8);
  const name = `Latarki ${code}`;
  const slug = `latarki-${code}`;
  const shop = await context.newPage();
  const row = page.getByRole("row", { name });
  const notice = (text: string | RegExp) => page.getByRole("status").filter({ hasText: text });
  const inMenu = page.getByRole("switch", { name: "Pokaż w menu" });

  try {
    await test.step("an empty form says what is missing", async () => {
      await page
        .getByRole("navigation", { name: "Menu panelu" })
        .getByRole("link", { name: "Kategorie" })
        .click();
      await expect(page).toHaveURL(/\/admin\/kategorie$/);
      await expect(page.getByRole("row", { name: "Organizery" })).toBeVisible();
      await page.getByRole("link", { name: "Dodaj kategorię" }).click();
      await expect(page).toHaveURL(/\/admin\/kategorie\/nowa$/);
      await page.getByRole("button", { name: "Dodaj kategorię" }).click();
      await expect(page.getByText("Podaj nazwę kategorii.")).toBeVisible();
      await expect(page.getByLabel("Nazwa kategorii")).toBeFocused();
    });

    await test.step("the form says when the menu would fold", async () => {
      await page.getByLabel("Nazwa kategorii").fill(name);
      await expect(page.getByText(`/kategoria/${slug}`)).toBeVisible();
      await expect(notice(/na komputerze będzie zwinięte w przycisk „Sklep ▾”/)).toBeVisible();
      await inMenu.click();
      await expect(notice(/będzie zwinięte/)).toHaveCount(0);
    });

    await test.step("a filled form lands in the shop", async () => {
      await page.getByLabel("Krótki opis").fill("Uchwyty na latarki.\nDo szafy.");
      const editor = page.getByRole("textbox", { name: "Dłuższy opis" });
      await editor.click();
      await page.getByRole("button", { name: "Pogrubienie" }).click();
      await page.keyboard.type("Trzyma mocno");
      await expect(editor.locator("strong")).toHaveText("Trzyma mocno");
      await page.getByLabel("Podpis pod nazwą").fill("Do szafy");
      await page
        .locator('input[type="file"]')
        .setInputFiles(await testPhoto("latarka.png", "#2288ee"));
      await expect(page.getByRole("button", { name: "Usuń zdjęcie" })).toBeVisible();
      await page.getByRole("switch", { name: "Pokaż na stronie głównej" }).click();
      await page.getByRole("button", { name: "Dodaj pytanie" }).click();
      await page.getByLabel("Pytanie", { exact: true }).fill("Jak zamontować?");
      await page.getByLabel("Odpowiedź").fill("Na wkręty.");
      await page.getByLabel("Tytuł w wyszukiwarce").fill("Uchwyty na latarki");
      await page.getByRole("button", { name: "Dodaj kategorię" }).click();
      await expect(notice("Dodano kategorię.")).toBeVisible();
      await expect(page.getByRole("heading", { level: 1, name: "Edytuj kategorię" })).toBeVisible();

      await shop.goto(`/kategoria/${slug}`);
      await expect(shop.getByRole("heading", { level: 1, name })).toBeVisible();
      await expect(shop.getByText("Uchwyty na latarki.")).toBeVisible();
      await expect(shop.locator("strong", { hasText: "Trzyma mocno" })).toBeVisible();
      await expect(shop.getByText("Jak zamontować?")).toBeVisible();
      await expect(shop).toHaveTitle("Uchwyty na latarki | 3DP");
      await expect(shop.locator('head meta[property="og:image"]')).toHaveAttribute(
        "content",
        /\/media\/categories\//,
      );
      await expect(shop.getByRole("banner").getByRole("link", { name })).toHaveCount(0);
    });

    await test.step("a changed address redirects and a taken one is refused", async () => {
      const address = page.getByLabel("Adres w sklepie");
      await address.fill("organizery");
      await page.getByRole("button", { name: "Zapisz zmiany" }).click();
      await expect(page.getByText("Ten adres ma już inna kategoria.")).toBeVisible();
      await expect(address).toBeFocused();
      await address.fill(`${slug}-nowe`);
      await saved(page);
      await shop.goto(`/kategoria/${slug}`);
      await expect(shop).toHaveURL(new RegExp(`/kategoria/${slug}-nowe$`));
    });

    await test.step("a form opened earlier in another tab does not overwrite a save", async () => {
      const tab = await context.newPage();
      await tab.goto(page.url());
      await tab.getByLabel("Podpis pod nazwą").fill("Z drugiej karty");
      await page.getByLabel("Podpis pod nazwą").fill("Na latarki");
      await saved(page);
      await tab.getByRole("button", { name: "Zapisz zmiany" }).click();
      await expect(tab.getByRole("alert").filter({ hasText: "w innej karcie" })).toBeVisible();
      await tab.close();
    });

    await test.step("the form fits at every width", async () => {
      for (const width of [1280, 768, 360]) {
        await page.setViewportSize({ width, height: 780 });
        await expectNoSidewaysScroll(page, `the form at ${width} px`);
        await expect(page.getByRole("button", { name: "Zapisz zmiany" })).toBeInViewport();
      }
      await page.setViewportSize({ width: 1440, height: 1000 });
    });

    await test.step("a switch of the list shows the tile on the home page", async () => {
      await page.getByRole("link", { name: "Kategorie", exact: true }).first().click();
      const onHome = row.getByRole("switch", { name: `Na stronie głównej: ${name}` });
      await onHome.click();
      await expect(notice(`${name} jest na stronie głównej.`)).toBeVisible();
      await shop.goto("/");
      const tile = shop
        .getByRole("navigation", { name: "Kategorie produktów" })
        .getByRole("link", { name });
      await expect(tile).toHaveAttribute("href", `/kategoria/${slug}-nowe`);
      await onHome.click();
      await expect(onHome).not.toBeChecked();
      await shop.reload();
      await expect(tile).toHaveCount(0);
    });

    // Always up: the categories of the seed are above, so there is a place to go, whatever the same
    // test does in another browser at that moment.
    const earlier = row.getByRole("button", { name: `Przesuń wyżej: ${name}` });

    await test.step("the order changes with the keyboard and keeps the focus", async () => {
      // In CI the same test in another browser may change the list in between; the refusal reads
      // the new one, and the next try works.
      await expect(async () => {
        await earlier.focus();
        await page.keyboard.press("Enter");
        await expect(notice(new RegExp(`${name}: miejsce \\d+ z \\d+`))).toBeVisible({
          timeout: 5000,
        });
      }).toPass();
      await expect(earlier).toBeFocused();
    });

    await test.step("a move on a list opened earlier is refused", async () => {
      const tab = await context.newPage();
      await tab.goto("/admin/kategorie");
      const outdated = tab.getByRole("button", { name: `Przesuń wyżej: ${name}` });
      await expect(outdated).toBeVisible();
      await page.getByRole("button", { name: "Zamknij komunikat" }).click();
      await expect(async () => {
        await earlier.click();
        await expect(notice(`${name}: miejsce`)).toBeVisible({ timeout: 5000 });
      }).toPass();
      await outdated.click();
      await expect(tab.getByRole("status").filter({ hasText: "Kolejność albo" })).toBeVisible();
      await tab.close();
    });

    await test.step("the list fits at every width", async () => {
      for (const width of [1280, 768, 360]) {
        await page.setViewportSize({ width, height: 780 });
        await expectNoSidewaysScroll(page, `the list at ${width} px`);
        await expect(row.getByRole("switch", { name: `W menu: ${name}` })).toBeVisible();
      }
    });

    await test.step("only an empty category can be deleted, and its address leads on", async () => {
      await page.getByRole("button", { name: "Usuń Organizery" }).click();
      await expect(notice(/^Organizery ma \d+ produkt/)).toBeInViewport();
      await expect(page.getByRole("dialog")).toHaveCount(0);

      await row.getByRole("button", { name: `Usuń ${name}` }).click();
      const dialog = page.getByRole("dialog", { name: "Usunąć kategorię?" });
      const submit = dialog.getByRole("button", { name: "Usuń kategorię" });
      await expect(submit).toBeDisabled();
      await dialog.getByLabel("Przekieruj klientów do").selectOption({ label: "Organizery" });
      await submit.click();
      await expect(notice(`Usunięto kategorię ${name}.`)).toBeVisible();
      await expect(row).toHaveCount(0);
      for (const old of [slug, `${slug}-nowe`]) {
        await shop.goto(`/kategoria/${old}`);
        await expect(shop).toHaveURL(/\/kategoria\/organizery$/);
      }
    });
  } finally {
    await removeCategories(code);
  }
});

import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { addProduct, removeArticles, signedInAdmin, testPhoto } from "./admin";
import { canonicalOf, expectAccessible, expectNoSidewaysScroll, readJsonLd } from "./page-checks";
import { resetAuthRateLimits } from "./rate-limits";

// Stage 14b: an article written, published, moved and deleted in the panel, checked in the shop
// right after. One test, because every admin needs a fresh account with 2FA. Runs in every
// project; the viewport is set here.

test.beforeEach(async () => {
  await resetAuthRateLimits();
});

const saved = async (page: Page) => {
  await page.getByRole("button", { name: "Zapisz zmiany" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Zapisano zmiany." })).toBeVisible();
};

test("admin writes and publishes an article", async ({ page, context }) => {
  // WebKit takes over two minutes for all the steps.
  test.setTimeout(480_000);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await signedInAdmin(page, "admin-articles");
  const code = randomUUID().slice(0, 8);
  const title = `Porządek w szafie ${code}`;
  const path = `/poradnik/porzadek-w-szafie-${code}`;
  const topic = `Temat ${code}`;
  const product = await addProduct();
  const shop = await context.newPage();
  await shop.emulateMedia({ reducedMotion: "reduce" });
  const notice = (text: string) => page.getByRole("status").filter({ hasText: text });
  const published = page.getByRole("switch", { name: "Opublikowany" });
  const editor = page.getByRole("textbox", { name: "Treść" });

  // Every place a customer or a search engine could find the article.
  const expectInShop = async (visible: boolean, address = path) => {
    const response = await shop.goto(address);
    expect(response?.status()).toBe(visible ? 200 : 404);
    for (const list of ["/poradnik", "/kategoria/organizery"]) {
      await shop.goto(list);
      await expect(shop.getByRole("link", { name: title })).toHaveCount(visible ? 1 : 0);
    }
    for (const file of ["/sitemap.xml", "/poradnik/rss.xml"]) {
      const text = await (await context.request.get(file)).text();
      expect(text.includes(address), file).toBe(visible);
    }
  };

  try {
    await test.step("an empty form says what is missing", async () => {
      await page
        .getByRole("navigation", { name: "Menu panelu" })
        .getByRole("link", { name: "Poradnik" })
        .click();
      await expect(page).toHaveURL(/\/admin\/poradnik$/);
      await page.getByRole("link", { name: "Dodaj artykuł" }).click();
      await expect(page).toHaveURL(/\/admin\/poradnik\/nowy$/);
      await page.getByRole("button", { name: "Dodaj artykuł" }).click();
      await expect(page.getByText("Podaj tytuł.")).toBeVisible();
      await expect(page.getByLabel("Tytuł", { exact: true })).toBeFocused();
    });

    await test.step("an article with a note to the owner is saved, but not published", async () => {
      await page.getByLabel("Tytuł", { exact: true }).fill(title);
      await expect(page.getByText(path)).toBeVisible();
      await page.getByLabel("Wstęp").fill("Wszystko na swoim miejscu.");
      await editor.click();
      await page.keyboard.type("TODO(owner): dopisz");
      await published.click();
      await page.getByRole("button", { name: "Dodaj artykuł" }).click();
      await expect(page.getByText("Uzupełnij miejsca oznaczone TODO")).toBeVisible();
      await published.click();
      await page.getByRole("button", { name: "Dodaj artykuł" }).click();
      await expect(notice("Dodano artykuł.")).toBeVisible();
      await expectInShop(false);
    });

    await test.step("the editor writes headings and photos", async () => {
      await editor.click();
      await page.keyboard.press("ControlOrMeta+a");
      await page.keyboard.press("Delete");
      await page.getByRole("button", { name: "Nagłówek", exact: true }).click();
      await page.keyboard.type("Ściany szafy");
      await page.keyboard.press("Enter");
      await page.keyboard.type("Uchwyty wieszamy na ścianie.");
      await page.keyboard.press("Enter");
      await page.getByRole("button", { name: "Podnagłówek" }).click();
      await page.keyboard.type("Mały sejf");
      await page.keyboard.press("Enter");
      await page.keyboard.type("Tu liczy się każdy centymetr.");
      await page.keyboard.press("Enter");

      await page.getByRole("button", { name: "Zdjęcie", exact: true }).click();
      const dialog = page.getByRole("dialog", { name: "Zdjęcie w tekście" });
      const insert = dialog.getByRole("button", { name: "Wstaw zdjęcie" });
      await expect(insert).toBeDisabled();
      await dialog
        .locator('input[type="file"]')
        .setInputFiles(await testPhoto("szafa.png", "#2288ee"));
      await expect(insert).toBeEnabled();
      await insert.click();
      await expect(dialog.getByText("Opisz zdjęcie.")).toBeVisible();
      await dialog.getByLabel("Opis zdjęcia").fill("Otwarta szafa");
      await insert.click();
      await expect(dialog).toHaveCount(0);
      await expect(editor.getByRole("img", { name: "Otwarta szafa" })).toBeVisible();

      // The selected photo opens in the same dialog.
      await editor.getByRole("img", { name: "Otwarta szafa" }).click();
      await page.getByRole("button", { name: "Zdjęcie", exact: true }).click();
      await dialog.getByLabel("Opis zdjęcia").fill("Szafa z uchwytami");
      await dialog.getByRole("button", { name: "Zapisz zdjęcie" }).click();
      await expect(editor.getByRole("img", { name: "Szafa z uchwytami" })).toBeVisible();
    });

    await test.step("a finished article is published with its cover, topic and product", async () => {
      const cover = page.getByRole("group", { name: "Zdjęcie okładki" });
      await cover
        .locator('input[type="file"]')
        .setInputFiles(await testPhoto("okladka.png", "#22aa66"));
      await expect(cover.getByRole("button", { name: "Usuń okładkę" })).toBeVisible();
      await page.getByLabel("Opis zdjęcia").fill("Uchwyty w szafie");
      await page.getByLabel("Tematy").fill(topic);
      await page.getByLabel("Szukaj produktu").fill(product.name);
      await page.getByRole("checkbox", { name: product.name }).check();
      await published.click();
      await saved(page);
      await expectInShop(true);
    });

    await test.step("the page of the article has what a reader and a search engine need", async () => {
      await shop.goto(path);
      await expect(shop).toHaveTitle(`${title} | 3DP`);
      await expect(shop.getByRole("heading", { level: 1, name: title })).toBeVisible();
      const contents = shop.getByRole("navigation", { name: "Spis treści" });
      await contents.getByRole("link", { name: "Mały sejf" }).click();
      await expect(shop).toHaveURL(new RegExp(`${path}#sekcja-maly-sejf$`));
      await expect(shop.getByRole("heading", { level: 3, name: "Mały sejf" })).toBeInViewport();
      const photo = shop.getByRole("img", { name: "Szafa z uchwytami" });
      await photo.scrollIntoViewIfNeeded();
      await expect
        .poll(() => photo.evaluate((image: HTMLImageElement) => image.naturalWidth))
        .toBeGreaterThan(0);
      await expect(shop.getByRole("heading", { name: "Produkty z artykułu" })).toBeVisible();
      await expect(shop.getByRole("link", { name: product.name }).first()).toBeVisible();

      expect(await readJsonLd(shop, "Article")).toMatchObject({
        headline: title,
        description: "Wszystko na swoim miejscu.",
        image: [expect.stringMatching(/^https?:.*\/media\/articles\//)],
        datePublished: expect.any(String),
        author: { "@type": "Organization", name: "3DP" },
      });
      expect(await readJsonLd(shop, "BreadcrumbList")).toMatchObject({
        itemListElement: [{ name: "Sklep" }, { name: "Poradnik" }, { name: title }],
      });
      await expect(canonicalOf(shop)).toHaveAttribute("href", new RegExp(`${path}$`));
      const image = shop.locator('head meta[property="og:image"]');
      const shared = await context.request.get((await image.getAttribute("content"))!);
      expect(shared.status()).toBe(200);
      expect(shared.headers()["content-type"]).toBe("image/webp");
      await expectAccessible(shop, "the article");
    });

    await test.step("a topic filters the list", async () => {
      await shop.goto("/poradnik");
      await expectAccessible(shop, "the guide");
      await expect(
        shop.getByRole("contentinfo").getByRole("link", { name: "Poradnik" }),
      ).toBeVisible();
      await shop.goto(`/poradnik?temat=temat-${code}`);
      await expect(shop.getByRole("main").getByRole("article")).toHaveCount(1);
      await expect(canonicalOf(shop)).toHaveAttribute("href", /\/poradnik$/);
      expect((await shop.goto("/poradnik?page=999"))?.status()).toBe(404);
    });

    await test.step("the pages fit at every width", async () => {
      for (const width of [1280, 768, 360]) {
        await page.setViewportSize({ width, height: 780 });
        await expectNoSidewaysScroll(page, `the form at ${width} px`);
        for (const address of [path, "/poradnik"]) {
          await shop.setViewportSize({ width, height: 780 });
          await shop.goto(address);
          await expectNoSidewaysScroll(shop, `${address} at ${width} px`);
        }
      }
      await page.setViewportSize({ width: 1440, height: 1000 });
    });

    await test.step("a changed address redirects", async () => {
      await page.getByLabel("Adres w sklepie").fill(`nowy-adres-${code}`);
      await saved(page);
      await shop.goto(path);
      await expect(shop).toHaveURL(new RegExp(`/poradnik/nowy-adres-${code}$`));
    });

    await test.step("the switch of the list hides the article, and a deletion leads to the guide", async () => {
      await page.getByRole("link", { name: "Poradnik", exact: true }).first().click();
      const row = page.getByRole("row", { name: title });
      await row.getByRole("switch", { name: `Opublikowany: ${title}` }).click();
      await expect(notice(`Artykułu „${title}” nie ma już w poradniku.`)).toBeVisible();
      await expectInShop(false, `/poradnik/nowy-adres-${code}`);
      expect((await shop.goto(path))?.status()).toBe(404);

      for (const width of [1280, 768, 360]) {
        await page.setViewportSize({ width, height: 780 });
        await expectNoSidewaysScroll(page, `the list at ${width} px`);
      }
      await row.getByRole("button", { name: `Usuń ${title}` }).click();
      const dialog = page.getByRole("dialog", { name: "Usunąć artykuł?" });
      await dialog.getByRole("button", { name: "Usuń artykuł" }).click();
      await expect(notice(`Usunięto artykuł „${title}”.`)).toBeVisible();
      await expect(row).toHaveCount(0);
      await shop.goto(path);
      await expect(shop).toHaveURL(/\/poradnik$/);
    });
  } finally {
    await removeArticles(code);
    await product.remove();
  }
});

test("a draft of the seed is waiting in the panel and nowhere else", async ({ page, request }) => {
  const draft = "/poradnik/jak-przechowywac-bron-w-domu";
  expect((await page.goto(draft))?.status()).toBe(404);
  await expect(page).toHaveTitle("Nie znaleziono strony | 3DP");
  for (const path of ["/sitemap.xml", "/poradnik/rss.xml", "/poradnik"]) {
    const response = await request.get(path);
    expect(response.status(), path).toBe(200);
    expect(await response.text(), path).not.toContain("jak-przechowywac-bron");
  }
});

import { expect, type Page, test } from "@playwright/test";
import { expectNoSidewaysScroll } from "./page-checks";

// The catalogue has a few categories, so the long menu comes from the preview page /dev/ui/menu.
// It renders the same header with names of its own and changes nothing in the database.
const longMenu = "/dev/ui/menu?kategorie=12";
const seededCategories = ["Pistolety", "Magazynki", "Organizery", "Akcesoria"];
const desktop = { width: 1280, height: 800 };
const phone = { width: 360, height: 640 };

const headerNav = (page: Page) =>
  page.getByRole("banner").getByRole("navigation", { name: "Kategorie sklepu" });
const drawer = (page: Page) => page.getByRole("dialog", { name: "Menu" });
const isFocused = (page: Page, text: string) =>
  page.evaluate((label) => document.activeElement?.textContent === label, text);

test.describe("header row", () => {
  // A phone profile lays the page out at its own width and has no header row.
  test.skip(({ isMobile }) => isMobile, "needs a desktop layout");
  test.use({ viewport: desktop });

  test("lists the few categories of the shop in one row", async ({ page }) => {
    await page.goto("/");
    const nav = headerNav(page);

    await expect(nav.getByRole("link")).toHaveText([
      ...seededCategories,
      "Wszystkie produkty",
      "Na zamówienie",
    ]);
    await expect(nav.getByRole("button", { name: "Sklep" })).toHaveCount(0);

    // The estimate on the server has to match a real browser: nothing sticks out of the row.
    const overflow = await nav.evaluate((element) => element.scrollWidth - element.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    await expectNoSidewaysScroll(page);
  });

  test("puts many categories behind a button", async ({ page }) => {
    await page.goto(longMenu);
    const nav = headerNav(page);
    const button = nav.getByRole("button", { name: "Sklep" });

    await expect(button).toHaveAttribute("aria-expanded", "false");
    await expect(nav.getByRole("link")).toHaveText(["Wszystkie produkty", "Na zamówienie"]);
    const listId = await button.getAttribute("aria-controls");
    const list = page.locator(`[id="${listId}"]`);
    await expect(list).toBeHidden();

    await button.click();
    await expect(button).toHaveAttribute("aria-expanded", "true");
    await expect(list.getByRole("link")).toHaveCount(12);
    for (const box of await list
      .getByRole("link")
      .evaluateAll((links) => links.map((link) => link.getBoundingClientRect().height))) {
      expect(box).toBeGreaterThanOrEqual(44);
    }
    await expectNoSidewaysScroll(page);

    await button.click();
    await expect(list).toBeHidden();
  });

  for (const key of ["Enter", "Space"]) {
    test(`opens with ${key} and closes with Escape`, async ({ page }) => {
      await page.goto(longMenu);
      const button = headerNav(page).getByRole("button", { name: "Sklep" });
      const first = headerNav(page).getByRole("link", { name: "Pistolety" });

      await button.focus();
      await page.keyboard.press(key);
      await expect(first).toBeVisible();
      await first.focus();
      await page.keyboard.press("Escape");

      await expect(first).toBeHidden();
      await expect(button).toBeFocused();
      await expect(button).toHaveAttribute("aria-expanded", "false");
    });
  }

  test("closes when Tab leaves the list", async ({ page, browserName }) => {
    await page.goto(longMenu);
    const nav = headerNav(page);
    const last = nav.getByRole("link", { name: "Kabury i pasy" });

    await nav.getByRole("button", { name: "Sklep" }).click();
    await last.focus();
    await expect(last).toBeFocused();
    // Safari moves between links with Option+Tab, unless the user changes a setting.
    await page.keyboard.press(browserName === "webkit" ? "Alt+Tab" : "Tab");

    await expect(last).toBeHidden();
    expect(await isFocused(page, "Kabury i pasy")).toBe(false);
  });

  test("closes after a click outside", async ({ page }) => {
    await page.goto(longMenu);
    const nav = headerNav(page);
    await nav.getByRole("button", { name: "Sklep" }).click();
    await expect(nav.getByRole("link", { name: "Pistolety" })).toBeVisible();

    await page.mouse.click(desktop.width - 40, desktop.height - 40);

    await expect(nav.getByRole("link", { name: "Pistolety" })).toBeHidden();
  });

  test("scrolls inside a low window instead of leaving it", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 500 });
    await page.goto(longMenu);
    const nav = headerNav(page);
    await nav.getByRole("button", { name: "Sklep" }).click();

    const box = await nav.getByRole("list").nth(1).boundingBox();
    expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(500);
    await nav.getByRole("link", { name: "Kabury i pasy" }).scrollIntoViewIfNeeded();
    await expect(nav.getByRole("link", { name: "Kabury i pasy" })).toBeInViewport();
  });
});

test.describe("drawer", () => {
  test.use({ viewport: phone });

  test("wraps a long unbroken name", async ({ page }) => {
    await page.goto("/dev/ui/menu?kategorie=1&dluga=1");
    await page.getByRole("button", { name: "Otwórz menu" }).click();

    const overflow = await drawer(page).evaluate(
      (element) => element.scrollWidth - element.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test("shows the few categories of the shop without a button", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Otwórz menu" }).click();

    await expect(
      drawer(page).getByRole("navigation", { name: "Kategorie sklepu" }).getByRole("link"),
    ).toHaveText([...seededCategories, "Wszystkie produkty", "Na zamówienie"]);
    await expect(drawer(page).getByRole("button", { name: "Sklep" })).toHaveCount(0);
  });

  test("folds many categories and closes them before itself", async ({ page }) => {
    await page.goto(longMenu);
    await page.getByRole("button", { name: "Otwórz menu" }).click();
    const button = drawer(page).getByRole("button", { name: "Sklep" });
    const first = drawer(page).getByRole("link", { name: "Pistolety" });
    await expect(button).toHaveAttribute("aria-expanded", "false");
    await expect(first).toBeHidden();
    expect((await button.boundingBox())?.height).toBeGreaterThanOrEqual(44);

    await button.focus();
    await page.keyboard.press("Enter");
    await expect(button).toHaveAttribute("aria-expanded", "true");
    await expect(drawer(page).getByRole("link", { name: "Kabury i pasy" })).toBeVisible();
    await expectNoSidewaysScroll(page);

    await page.keyboard.press("Escape");
    await expect(first).toBeHidden();
    await expect(button).toBeFocused();
    await expect(drawer(page)).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(drawer(page)).toBeHidden();
  });

  test("closes the list after a click beside it and opens folded again", async ({ page }) => {
    await page.goto(longMenu);
    await page.getByRole("button", { name: "Otwórz menu" }).click();
    const button = drawer(page).getByRole("button", { name: "Sklep" });

    await button.click();
    await drawer(page).getByRole("heading", { name: "Menu" }).click();
    await expect(button).toHaveAttribute("aria-expanded", "false");
    await expect(drawer(page)).toBeVisible();

    // A link below the open list has to work with the first tap.
    await button.click();
    await drawer(page).getByRole("link", { name: "Wszystkie produkty" }).click();
    await expect(page).toHaveURL(/\/sklep$/);
    await expect(drawer(page)).toBeHidden();
  });
});

test.describe("links for search engines", () => {
  const headerOf = (html: string) => html.slice(html.indexOf("<header"), html.indexOf("</header>"));

  test("are in the HTML of the server, also behind the button", async ({ request }) => {
    const shop = headerOf(await (await request.get("/regulamin")).text());
    expect(shop).toContain('href="/kategoria/uchwyty-na-pistolety"');
    expect(shop).toContain('href="/kategoria/akcesoria-strzeleckie"');
    expect(shop).toContain('href="/sklep"');

    const long = headerOf(await (await request.get(longMenu)).text());
    expect(long.match(/href="\/kategoria\//g)).toHaveLength(12);
  });

  test("keep the product page cached", async ({ request }) => {
    const path = "/produkt/uchwyt-na-latarke";
    await request.get(path);
    const response = await request.get(path);

    expect(response.headers()["x-nextjs-cache"]).toMatch(/HIT|STALE/);
    expect(headerOf(await response.text())).toContain('href="/kategoria/organizery"');
  });

  test("work without categories", async ({ page }) => {
    await page.goto("/dev/ui/menu?kategorie=0");

    const footer = page.getByRole("contentinfo");
    await expect(footer.getByRole("link", { name: "Wszystkie produkty" })).toBeVisible();
    await expect(page.locator('a[href^="/kategoria/"]')).toHaveCount(0);
    await expect(page.locator("[aria-controls][aria-expanded]:not([aria-haspopup])")).toHaveCount(
      0,
    );
  });
});

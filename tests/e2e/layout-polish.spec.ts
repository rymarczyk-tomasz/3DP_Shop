import { expect, type Page, test } from "@playwright/test";

const product = "/produkt/uchwyt-na-latarke";
const category = "/kategoria/uchwyty-na-pistolety";

const header = (page: Page) => page.getByRole("banner");

async function scrollTo(page: Page, y: number) {
  await page.evaluate((top) => window.scrollTo({ top, behavior: "instant" }), y);
}

async function expectCompact(page: Page, isCompact: boolean) {
  await expect(header(page)).toHaveAttribute("data-compact", String(isCompact));
}

// Measuring during the header transition would read in-between values.
async function waitForTransitions(page: Page) {
  await page.waitForFunction(() =>
    document.getAnimations().every((animation) => animation.playState !== "running"),
  );
}

async function horizontalOverflow(page: Page) {
  return page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
}

test.describe("sticky header", () => {
  test("stays at the top while the info bar scrolls away", async ({ page }) => {
    await page.goto("/");
    const infoBar = page.getByText("Projekt i druk 3D w Polsce");
    await expect(infoBar).toBeInViewport();
    // No TODO(owner) placeholders in the shop (src/content/pl/layout.ts).
    await expect(page.getByText(/\[KWOTA\]|\[CZAS\]/)).toHaveCount(0);

    await scrollTo(page, 600);
    await waitForTransitions(page);

    await expect(infoBar).not.toBeInViewport();
    expect((await header(page).boundingBox())?.y).toBe(0);
    await expect(header(page).getByRole("link", { name: /Koszyk/ })).toBeVisible();
  });

  test("turns compact after 40 px and back", async ({ page }) => {
    await page.goto("/");
    await expectCompact(page, false);
    const logo = header(page).getByRole("img").locator("visible=true");
    const fullHeight = (await logo.boundingBox())?.height ?? 0;

    await scrollTo(page, 80);
    await expectCompact(page, true);
    await waitForTransitions(page);

    const compactHeight = (await logo.boundingBox())?.height ?? 0;
    expect(compactHeight).toBeLessThan(fullHeight);
    expect(compactHeight).toBeLessThanOrEqual(40);
    expect((await header(page).boundingBox())?.height).toBeLessThanOrEqual(56);

    await scrollTo(page, 0);
    await expectCompact(page, false);
  });

  test("has a solid surface background when compact", async ({ page }) => {
    await page.goto("/");
    await scrollTo(page, 80);
    await expectCompact(page, true);
    await waitForTransitions(page);

    const surface = await page
      .locator("article")
      .first()
      .evaluate((card) => getComputedStyle(card).backgroundColor);
    await expect(header(page)).toHaveCSS("background-color", surface);
    await expect(header(page)).toHaveCSS("backdrop-filter", "none");
  });

  test("does not move the page when it turns compact", async ({ page }) => {
    await page.goto("/");
    const mainTop = () =>
      page.evaluate(() => {
        const main = document.querySelector("main");
        return (main?.getBoundingClientRect().top ?? 0) + window.scrollY;
      });
    const pageHeight = () => page.evaluate(() => document.documentElement.scrollHeight);
    const topBefore = await mainTop();
    const heightBefore = await pageHeight();

    await scrollTo(page, 80);
    await expectCompact(page, true);
    await waitForTransitions(page);

    expect(await mainTop()).toBeCloseTo(topBefore, 0);
    expect(await pageHeight()).toBe(heightBefore);
  });

  test("has no animation with reduced motion", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");

    await expect(header(page)).toHaveCSS("transition-property", "none");
  });

  test("does not scroll sideways when compact", async ({ page }) => {
    await page.goto(product);
    await scrollTo(page, 400);
    await expectCompact(page, true);

    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  });

  test("does not cover an anchor", async ({ page }) => {
    await page.goto(`${category}#faq`);
    await expectCompact(page, true);
    await waitForTransitions(page);

    const headerBox = await header(page).boundingBox();
    const headingBox = await page
      .getByRole("heading", { name: "Najczęstsze pytania" })
      .boundingBox();
    expect(headingBox?.y).toBeGreaterThanOrEqual((headerBox?.y ?? 0) + (headerBox?.height ?? 0));
  });

  test("stays under the open drawer", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await scrollTo(page, 400);
    await expectCompact(page, true);

    await page.getByRole("button", { name: "Otwórz menu" }).click();
    await expect(page.getByRole("dialog", { name: "Menu" })).toBeVisible();

    const isDrawerOnTop = await page.evaluate(() =>
      Boolean(document.elementFromPoint(40, 20)?.closest('[role="dialog"]')),
    );
    expect(isDrawerOnTop).toBe(true);
  });
});

test.describe("header width", () => {
  for (const width of [768, 1024, 1180, 1280]) {
    for (const path of ["/", product]) {
      test(`${path} fits at ${width} px`, async ({ page, isMobile }) => {
        test.skip(isMobile, "phones have a fixed layout width");

        await page.setViewportSize({ width, height: 800 });
        await page.goto(path);

        expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
        const nav = header(page).getByRole("navigation");
        const menu = header(page).getByRole("button", { name: "Otwórz menu" });
        await expect(width >= 1280 ? nav : menu).toBeVisible();
        await expect(width >= 1280 ? menu : nav).toBeHidden();

        const cart = await header(page)
          .getByRole("link", { name: /Koszyk/ })
          .boundingBox();
        expect((cart?.x ?? 0) + (cart?.width ?? 0)).toBeLessThanOrEqual(width);
      });
    }
  }
});

test.describe("focus ring", () => {
  test("shows for the keyboard but not after a mouse click", async ({ page, isMobile }) => {
    test.skip(isMobile, "needs a mouse and a keyboard");

    await page.goto("/");
    const toggle = header(page).getByRole("button", { name: /Włącz/ });

    await toggle.click();
    await expect(toggle).toHaveCSS("outline-style", "none");

    // Starts just before the toggle. WebKit may skip links, so the number of steps varies.
    await header(page).getByRole("link", { name: "Szukaj" }).focus();
    for (let presses = 0; presses < 3; presses += 1) {
      await page.keyboard.press("Tab");
      const isFocused = await toggle.evaluate((element) => element === document.activeElement);
      if (isFocused) break;
    }

    await expect(toggle).toBeFocused();
    await expect(toggle).toHaveCSS("outline-style", "solid");
  });
});

test.describe("product cards", () => {
  for (const [name, path] of [
    ["home page", "/"],
    ["category", "/kategoria/akcesoria-strzeleckie"],
  ] as const) {
    test(`keep prices in line on the ${name}`, async ({ page }) => {
      await page.goto(path);

      const rows = await page.locator("article").evaluateAll((cards) => {
        const buttonsByRow = new Map<number, number[]>();
        for (const card of cards) {
          const button = card.querySelector("button");
          if (!button) continue;
          const top = Math.round(card.getBoundingClientRect().top);
          const box = button.getBoundingClientRect();
          buttonsByRow.set(top, [...(buttonsByRow.get(top) ?? []), box.top + box.height / 2]);
        }
        return [...buttonsByRow.values()];
      });

      expect(rows.length).toBeGreaterThan(0);
      for (const row of rows) {
        expect(Math.max(...row) - Math.min(...row)).toBeLessThan(1);
      }
    });
  }

  test("show the Omnibus note below the price line", async ({ page }) => {
    await page.goto("/kategoria/akcesoria-strzeleckie");

    const card = page.locator("article", { hasText: "Uchwyt na latarkę" });
    const note = await card.getByText(/Najniższa cena z 30 dni/).boundingBox();
    const button = await card.getByRole("button").boundingBox();
    expect(note?.y).toBeGreaterThanOrEqual((button?.y ?? 0) + (button?.height ?? 0) - 1);
  });
});

test.describe("image placeholder", () => {
  const brightness = (color: string) => {
    const [red = 0, green = 0, blue = 0] = color.match(/[\d.]+/g)?.map(Number) ?? [];
    return (red + green + blue) / 3;
  };

  for (const colorScheme of ["light", "dark"] as const) {
    test(`follows the ${colorScheme} theme`, async ({ page }) => {
      const requests: string[] = [];
      page.on("request", (request) => requests.push(request.url()));
      await page.emulateMedia({ colorScheme });
      await page.goto("/");

      const colors = await page
        .locator("[data-image-placeholder]")
        .evaluateAll((items) => items.map((item) => getComputedStyle(item).backgroundColor));

      expect(colors.length).toBeGreaterThan(5);
      expect(new Set(colors).size).toBe(1);
      const value = brightness(colors[0] ?? "");
      expect(colorScheme === "light" ? value > 200 : value < 60).toBe(true);
      expect(requests.filter((url) => url.includes("/placeholders/"))).toEqual([]);
    });
  }
});

test.describe("footer links", () => {
  test("are underlined only on hover", async ({ page, isMobile }) => {
    await page.goto(product);
    const link = page.getByRole("contentinfo").getByRole("link", { name: "Regulamin" });
    await expect(link).toHaveCSS("text-decoration-line", "none");

    if (!isMobile) {
      await link.hover();
      await expect(link).toHaveCSS("text-decoration-line", "underline");
    }

    const contentLink = page
      .getByRole("navigation", { name: "Ścieżka nawigacji" })
      .getByRole("link")
      .first();
    await expect(contentLink).toHaveCSS("text-decoration-line", "underline");
  });

  test("use the muted text colour", async ({ page }) => {
    await page.goto(product);

    const colors = await page.evaluate(() => {
      const link = document.querySelector("footer a");
      const probe = document.createElement("span");
      probe.className = "text-muted";
      document.body.append(probe);
      const muted = getComputedStyle(probe).color;
      probe.remove();
      return { link: link && getComputedStyle(link).color, muted };
    });

    expect(colors.link).toBe(colors.muted);
  });

  test("credit the author with a plain name link that opens a new tab", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto(product);

    const footer = page.getByRole("contentinfo");
    await expect(footer.getByText("Realizacja:")).toBeVisible();
    const credit = footer.getByRole("link", {
      name: "Tomasz Rymarczyk (otwiera się w nowej karcie)",
    });
    await expect(credit).toHaveAttribute("href", "https://tomaszrymarczyk.pl");
    await expect(credit).toHaveAttribute("target", "_blank");
    await expect(credit).toHaveAttribute("rel", "noopener");
    // The visible anchor text is the name only.
    await expect(credit.locator(":scope > :not(.sr-only)")).toHaveCount(0);
    await expect(credit).toHaveCSS("text-decoration-line", "underline");

    const box = await credit.boundingBox();
    expect(box?.height).toBeGreaterThanOrEqual(44);
    const { muted, color, scrolls } = await credit.evaluate((link) => {
      const probe = document.createElement("span");
      probe.className = "text-muted";
      document.body.append(probe);
      const mutedColor = getComputedStyle(probe).color;
      probe.remove();
      return {
        muted: mutedColor,
        color: getComputedStyle(link).color,
        scrolls: document.documentElement.scrollWidth > window.innerWidth,
      };
    });
    expect(color).toBe(muted);
    expect(scrolls).toBe(false);

    await credit.focus();
    await expect(credit).toHaveCSS("outline-style", "solid");
  });
});

import { expect, type Page, test } from "@playwright/test";

const saleProduct = "/produkt/uchwyt-na-latarke";
const pausedProduct = "/produkt/organizer-na-akcesoria-do-czyszczenia";
const fullProduct = "/produkt/uchwyt-magnetyczny-na-pistolet-2-magazynki";
const pistolCategory = "/kategoria/uchwyty-na-pistolety";

type JsonLdBlock = Record<string, unknown>;

async function readJsonLd(page: Page, type: string): Promise<JsonLdBlock> {
  const blocks = await page.locator('script[type="application/ld+json"]').allTextContents();
  const block = blocks
    .map((text) => JSON.parse(text) as JsonLdBlock)
    .find((data) => data["@type"] === type);
  expect(block, `JSON-LD ${type}`).toBeDefined();
  return block as JsonLdBlock;
}

const canonicalOf = (page: Page) => page.locator('head link[rel="canonical"]');
const robotsOf = (page: Page) => page.locator('head meta[name="robots"]');

async function expectOneHeading(page: Page) {
  await expect(page.locator("h1")).toHaveCount(1);
}

async function expectNoSidewaysScroll(page: Page) {
  await page.setViewportSize({ width: 360, height: 740 });
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

test.describe("home page", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
  });

  test("has metadata and structured data", async ({ page }) => {
    await expectOneHeading(page);
    await expect(canonicalOf(page)).toHaveAttribute("href", /^https?:\/\/[^/]+\/?$/);
    await readJsonLd(page, "Organization");
    await readJsonLd(page, "WebSite");
  });

  test("links to the categories and the custom order page", async ({ page }) => {
    const tiles = page.getByRole("navigation", { name: "Kategorie produktów" });
    await expect(tiles.getByRole("link", { name: /Magazynki/ })).toHaveAttribute(
      "href",
      "/kategoria/uchwyty-na-magazynki",
    );
    await page.getByRole("link", { name: "Wyślij zapytanie" }).click();
    await expect(page).toHaveURL(/\/na-zamowienie$/);
  });

  test("filters the featured products by category", async ({ page }) => {
    const section = page.getByRole("region", { name: "Najczęściej wybierane" });
    const pistolStand = section.getByRole("link", { name: "Stojak na 3 pistolety" });
    const organizer = section.getByRole("link", { name: "Organizer na amunicję" });
    await expect(pistolStand).toBeVisible();
    await expect(organizer).toBeVisible();

    await section.getByRole("button", { name: "Organizery" }).click();

    await expect(organizer).toBeVisible();
    await expect(pistolStand).toBeHidden();
    await expect(section.getByRole("button", { name: "Organizery" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  test("shows the Allegro rating as a shop rating", async ({ page }) => {
    await expect(page.getByText("128 opinii na Allegro")).toBeVisible();
    await expect(page.getByText(/nie dotyczy konkretnego produktu/)).toBeVisible();
  });
});

test.describe("category page", () => {
  test("shows the listing with metadata and structured data", async ({ page }) => {
    await page.goto(pistolCategory);

    await expectOneHeading(page);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Pistolety");
    await expect(canonicalOf(page)).toHaveAttribute("href", new RegExp(`${pistolCategory}$`));
    await expect(robotsOf(page)).toHaveCount(0);
    await readJsonLd(page, "BreadcrumbList");
    await readJsonLd(page, "FAQPage");
    await expect(page.getByText("Jak zamontować uchwyt w szafie?")).toBeVisible();
  });

  test("sorts by price", async ({ page }) => {
    await page.goto(pistolCategory);
    await page.getByRole("link", { name: "Cena rosnąco" }).click();

    await expect(page).toHaveURL(/sort=cena-rosnaco/);
    await expect(page.getByRole("heading", { level: 2 }).first()).toHaveText(
      "Uchwyt na pistolet do szafy",
    );
  });

  test("gives a sorted view noindex and a clean canonical", async ({ page }) => {
    await page.goto(`${pistolCategory}?sort=cena-rosnaco`);

    await expect(canonicalOf(page)).toHaveAttribute("href", new RegExp(`${pistolCategory}$`));
    await expect(robotsOf(page)).toHaveAttribute("content", /noindex/);
  });

  test("filters products that are ready to ship", async ({ page }) => {
    await page.goto(`${pistolCategory}?gotowe=1`);

    await expect(page.getByRole("link", { name: "Stojak na 3 pistolety" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Uchwyt na pistolet do szafy" })).toBeVisible();
  });

  test("hides the add button for a paused product", async ({ page }) => {
    await page.goto("/kategoria/organizery");

    await expect(page.getByText("Chwilowo niedostępny")).toBeVisible();
    await expect(
      page.getByRole("button", { name: /Dodaj do koszyka: Organizer na akcesoria/ }),
    ).toHaveCount(0);
  });
});

test.describe("product page", () => {
  test("shows a sale with the Omnibus notice and structured data", async ({ page }) => {
    await page.goto(saleProduct);

    await expectOneHeading(page);
    await expect(page.getByText("Najniższa cena z 30 dni przed obniżką: 26,00 zł")).toBeVisible();
    await expect(page.locator("main s")).toHaveText("26,00 zł");
    await expect(page.getByText("Gotowy do wysyłki: 24–48 h")).toBeVisible();

    const product = await readJsonLd(page, "Product");
    expect(product.offers).toMatchObject({
      price: "22.00",
      priceCurrency: "PLN",
      availability: "https://schema.org/InStock",
    });
    expect(product).not.toHaveProperty("aggregateRating");
    await readJsonLd(page, "BreadcrumbList");
  });

  test("shows the specification, fit and related products", async ({ page }) => {
    await page.goto(fullProduct);

    await expect(page.getByText("Wkręty albo taśma dwustronna")).toBeVisible();
    await expect(page.getByText("Popularne pistolety i magazynki dwurzędowe")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Pasuje do zestawu" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Organizer na amunicję" })).toBeVisible();
  });

  test("has no Allegro rating", async ({ page }) => {
    await page.goto(fullProduct);

    await expect(page.getByText(/opinii na Allegro/)).toHaveCount(0);
  });

  test("stops the quantity at the limit and points to the contact form", async ({ page }) => {
    await page.goto(fullProduct);
    const increase = page.getByRole("button", { name: "Zwiększ ilość" });
    const limitNote = page.getByRole("link", { name: "Większa ilość? Napisz do nas" });
    await expect(limitNote).toHaveCount(0);

    for (let clicks = 0; clicks < 9; clicks += 1) {
      await increase.click();
    }

    await expect(increase).toBeDisabled();
    await expect(limitNote).toHaveAttribute("href", "/na-zamowienie");
  });

  test("calls the empty add-to-cart action without an error", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(fullProduct);
    const button = page.getByRole("button", { name: "Dodaj do koszyka", exact: true });

    const action = page.waitForResponse(
      (response) => response.request().method() === "POST" && response.ok(),
    );
    await button.click();
    await action;

    await expect(button).toBeEnabled();
    expect(errors).toEqual([]);
  });

  test("shows a paused product without purchase controls", async ({ page }) => {
    await page.goto(pausedProduct);

    await expect(page.getByRole("button", { name: "Dodaj do koszyka", exact: true })).toHaveCount(
      0,
    );
    await expect(page.getByRole("button", { name: "Zwiększ ilość" })).toHaveCount(0);
    await expect(page.getByText("Chwilowo niedostępny").first()).toBeVisible();
    await expect(page.getByRole("link", { name: "Zapytaj o dostępność" })).toBeVisible();

    const product = await readJsonLd(page, "Product");
    expect(product.offers).toMatchObject({ availability: "https://schema.org/OutOfStock" });
  });
});

test.describe("search", () => {
  test("finds a product without Polish letters", async ({ page }) => {
    await page.goto("/szukaj");
    await page.getByLabel("Czego szukasz?").fill("latarke");
    await page.getByRole("button", { name: "Szukaj" }).click();

    await expect(page).toHaveURL(/q=latarke/);
    await expect(page.getByRole("link", { name: "Uchwyt na latarkę" })).toBeVisible();
    await expect(robotsOf(page)).toHaveAttribute("content", "noindex, follow");
  });

  test("matches every word in any position", async ({ page }) => {
    await page.goto("/szukaj?q=uchwyt+na+magazynki");

    await expect(
      page.getByRole("link", { name: "Uchwyt magnetyczny na 3 magazynki" }),
    ).toBeVisible();
  });

  test("suggests categories when nothing matches", async ({ page }) => {
    await page.goto("/szukaj?q=pralka");

    await expect(page.getByText("Nic nie znaleźliśmy")).toBeVisible();
    await expect(page.getByRole("main").getByRole("link", { name: "Organizery" })).toBeVisible();
  });
});

test.describe("addresses", () => {
  test("uses real status codes for missing pages", async ({ request }) => {
    for (const path of [
      "/produkt/nie-ma-takiego",
      "/kategoria/nie-ma-takiej",
      `${pistolCategory}?page=99`,
    ]) {
      expect((await request.get(path)).status(), path).toBe(404);
    }
  });

  test("redirects old slugs permanently", async ({ request }) => {
    const moved = [
      ["/produkt/stary-uchwyt-na-latarke", saleProduct],
      ["/kategoria/stare-organizery", "/kategoria/organizery"],
    ] as const;

    for (const [from, to] of moved) {
      const response = await request.get(from, { maxRedirects: 0 });
      expect(response.status(), from).toBe(308);
      // The first render of an ISR route repeats the header with the same value.
      const locations = new Set(response.headers().location?.split(", "));
      expect([...locations], from).toEqual([to]);
    }
  });

  test("keeps metadata in the HTML sent by the server", async ({ request }) => {
    for (const path of ["/", pistolCategory, saleProduct]) {
      const html = await (await request.get(path)).text();
      const head = html.slice(0, html.indexOf("</head>"));

      expect(head, path).toContain("<title>");
      expect(head, path).toContain('rel="canonical"');
      expect(head, path).toContain('name="description"');
      expect(head, path).toContain('property="og:locale" content="pl_PL"');
    }
  });

  test("publishes the sitemap and robots rules", async ({ request }) => {
    const sitemap = await (await request.get("/sitemap.xml")).text();
    expect(sitemap).toContain(`${pistolCategory}</loc>`);
    expect(sitemap).toContain(`${saleProduct}</loc>`);
    expect(sitemap).toContain(`${pausedProduct}</loc>`);

    const robots = await (await request.get("/robots.txt")).text();
    for (const path of ["/admin", "/konto", "/koszyk", "/kasa", "/zamowienie", "/api"]) {
      expect(robots).toContain(`Disallow: ${path}`);
    }
    expect(robots).not.toContain("Disallow: /szukaj");
  });

  test("opens the legal templates and the custom order page", async ({ page }) => {
    for (const [path, heading] of [
      ["/regulamin", "Regulamin"],
      ["/polityka-prywatnosci", "Polityka prywatności"],
      ["/zwroty", "Zwroty i reklamacje"],
      ["/kontakt", "Kontakt"],
      ["/na-zamowienie", "Na zamówienie"],
    ] as const) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(heading);
    }
  });
});

test.describe("narrow screens", () => {
  for (const path of ["/", pistolCategory, saleProduct, "/szukaj?q=uchwyt", "/regulamin"]) {
    test(`${path} does not scroll sideways at 360 px`, async ({ page }) => {
      await page.goto(path);
      await expectNoSidewaysScroll(page);
    });
  }

  test("keeps the add-to-cart label on one line at 360 px", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto(saleProduct);

    const box = await page
      .getByRole("button", { name: "Dodaj do koszyka", exact: true })
      .boundingBox();
    expect(box?.height).toBeLessThanOrEqual(60);
  });
});

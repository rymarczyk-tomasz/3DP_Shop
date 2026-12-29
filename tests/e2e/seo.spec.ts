import { expect, type Page, test } from "@playwright/test";
import { canonicalOf, readJsonLd, robotsOf } from "./page-checks";

// docs/SEO.md, sections 2-4, on every kind of public page: the metadata, the headings, the photo
// descriptions and the structured data, as a search engine reads them.

const category = "/kategoria/uchwyty-na-pistolety";
const product = "/produkt/uchwyt-na-latarke";

type JsonLdBlock = Record<string, unknown>;

async function jsonLdBlocks(page: Page): Promise<JsonLdBlock[]> {
  const texts = await page.locator('script[type="application/ld+json"]').allTextContents();
  return texts.map((text) => JSON.parse(text) as JsonLdBlock);
}

async function expectSoundPage(page: Page, path: string) {
  const response = await page.goto(path);
  expect.soft(response?.status(), path).toBe(200);

  const title = await page.title();
  expect.soft(title.length, `title of ${path}: ${title}`).toBeGreaterThan(10);
  expect.soft(title.length, `title of ${path}: ${title}`).toBeLessThanOrEqual(60);
  const descriptions = page.locator('head meta[name="description"]');
  await expect.soft(descriptions, `description of ${path}`).toHaveCount(1);
  const description = (await descriptions.first().getAttribute("content")) ?? "";
  expect.soft(description.length, `description of ${path}`).toBeGreaterThan(50);
  expect.soft(description.length, `description of ${path}`).toBeLessThanOrEqual(160);

  await expect.soft(canonicalOf(page), `canonical of ${path}`).toHaveCount(1);
  const canonical = await canonicalOf(page).first().getAttribute("href");
  expect.soft(new URL(canonical ?? "", page.url()).pathname, `canonical of ${path}`).toBe(path);
  expect.soft(canonical, `canonical of ${path}`).toMatch(/^https?:\/\//);
  for (const property of ["og:title", "og:description", "og:url", "og:image"]) {
    await expect
      .soft(page.locator(`head meta[property="${property}"]`), `${property} of ${path}`)
      .toHaveCount(1);
  }
  await expect
    .soft(page.locator('head meta[name="twitter:card"]'), path)
    .toHaveAttribute("content", "summary_large_image");

  // One h1 and no level left out on the way down, before the footer.
  const levels = await page
    .locator("main :is(h1, h2, h3, h4, h5, h6)")
    .evaluateAll((headings) => headings.map(({ tagName }) => Number(tagName.slice(1))));
  expect
    .soft(
      levels.filter((level) => level === 1),
      `h1 of ${path}`,
    )
    .toHaveLength(1);
  expect.soft(levels[0], `first heading of ${path}`).toBe(1);
  const skips = levels.filter((level, index) => index > 0 && level > levels[index - 1]! + 1);
  expect.soft(skips, `skipped heading levels on ${path}: ${levels.join(" ")}`).toEqual([]);

  await expect.soft(page.locator("img:not([alt])"), `photos of ${path}`).toHaveCount(0);

  for (const block of await jsonLdBlocks(page)) {
    expect.soft(block, `JSON-LD of ${path}`).toMatchObject({
      "@context": "https://schema.org",
      "@type": expect.any(String),
    });
  }
}

test("public pages have sound metadata, headings and photos", async ({ page }) => {
  test.setTimeout(120_000);
  for (const path of [
    "/",
    "/sklep",
    category,
    "/kategoria/uchwyty-na-magazynki",
    "/kategoria/organizery",
    "/kategoria/akcesoria-strzeleckie",
    product,
    "/na-zamowienie",
    "/kontakt",
    "/regulamin",
    "/polityka-prywatnosci",
    "/polityka-cookies",
    "/zwroty",
    "/dostawa-i-platnosci",
    "/formularz-odstapienia",
    "/odstap-od-umowy",
    "/znajdz-zamowienie",
    "/newsletter",
  ]) {
    await expectSoundPage(page, path);
  }
});

test("pages below the home page say where they are", async ({ page }) => {
  for (const path of ["/sklep", category, product, "/na-zamowienie", "/kontakt", "/regulamin"]) {
    await page.goto(path);
    const { itemListElement } = await readJsonLd(page, "BreadcrumbList");
    const trail = itemListElement as { position: number; name: string; item: string }[];
    expect(
      trail.map(({ position }) => position),
      path,
    ).toEqual(trail.map((_, index) => index + 1));
    expect(new URL(trail.at(-1)!.item).pathname, path).toBe(path);
    await expect(
      page.locator('[aria-current="page"]', { hasText: trail.at(-1)!.name }),
    ).toBeVisible();
  }
});

test("sitemap lists the pages worth finding, and only those", async ({ page, request }) => {
  const xml = await (await request.get("/sitemap.xml")).text();
  const paths = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, url]) => new URL(url!).pathname);
  expect(new Set(paths).size).toBe(paths.length);
  expect(paths).toEqual(
    expect.arrayContaining(["/", "/sklep", category, product, "/na-zamowienie"]),
  );
  // Not the guide: its own spec adds and removes articles at the same time.
  for (const path of paths.filter((path) => !path.startsWith("/poradnik"))) {
    const response = await request.get(path, { maxRedirects: 0 });
    expect(response.status(), path).toBe(200);
    const html = await response.text();
    expect(html, path).not.toMatch(/<meta name="robots" content="[^"]*noindex/);
  }
  // A template of a legal text waits for the owner, so it stays out of both.
  await page.goto("/regulamin");
  await expect(robotsOf(page)).toHaveAttribute("content", /noindex/);
  expect(paths).not.toContain("/regulamin");
});

test("views of a list never compete with the list", async ({ page }) => {
  for (const query of ["sort=cena-malejaco", "gotowe=1", "gotowe=1&sort=najnowsze"]) {
    for (const path of ["/sklep", category]) {
      await page.goto(`${path}?${query}`);
      await expect(robotsOf(page)).toHaveAttribute("content", "noindex, follow");
      expect(new URL((await canonicalOf(page).getAttribute("href"))!).search).toBe("");
    }
  }
  // A campaign address is the same page.
  await page.goto(`${category}?utm_source=forum`);
  await expect(robotsOf(page)).toHaveCount(0);
  await expect(canonicalOf(page)).toHaveAttribute("href", new RegExp(`${category}$`));
});

test("a missing page says so in its title and stays out of the index", async ({ page }) => {
  for (const path of ["/produkt/nie-ma-takiego", "/kategoria/nie-ma-takiej", "/nie-ma-takiej"]) {
    const response = await page.goto(path);
    expect(response?.status(), path).toBe(404);
    await expect(page, path).toHaveTitle("Nie znaleziono strony | 3DP");
    await expect(robotsOf(page).first(), path).toHaveAttribute("content", /noindex/);
    await expect(canonicalOf(page), path).toHaveCount(0);
  }
});

test("home, category and product carry complete structured data", async ({ page }) => {
  await page.goto("/");
  expect(await readJsonLd(page, "Organization")).toMatchObject({
    name: "3DP",
    url: expect.stringMatching(/^https?:/),
    logo: expect.stringMatching(/^https?:.*\.svg$/),
  });
  expect(await readJsonLd(page, "WebSite")).toMatchObject({
    potentialAction: { "@type": "SearchAction" },
  });

  await page.goto(category);
  const { itemListElement } = await readJsonLd(page, "ItemList");
  const items = itemListElement as { url: string }[];
  expect(items.length).toBeGreaterThan(0);
  for (const { url } of items) expect(url).toMatch(/^https?:\/\/[^/]+\/produkt\/[a-z0-9-]+$/);
  const faq = await readJsonLd(page, "FAQPage");
  for (const { name } of faq.mainEntity as { name: string }[]) {
    await expect(page.getByText(name, { exact: true })).toBeVisible();
  }

  await page.goto(product);
  const data = await readJsonLd(page, "Product");
  expect(data).toMatchObject({
    name: "Uchwyt na latarkę",
    description: expect.any(String),
    sku: expect.any(String),
    brand: { "@type": "Brand", name: "3DP" },
    offers: { "@type": "Offer", priceCurrency: "PLN", price: expect.stringMatching(/^\d+\.\d\d$/) },
  });
  // Without photos the property is left out: an empty list is an error for Google.
  expect(data.image).not.toEqual([]);
  expect(data).not.toHaveProperty("aggregateRating");
});

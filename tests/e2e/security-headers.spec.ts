import { expect, type Page, test } from "@playwright/test";
import { signedInAdmin, testPhoto } from "./admin";
import { acceptAndOrder, fillContact, orderPage } from "./checkout-steps";
import { watchPolicy } from "./csp-watch";
import { readJsonLd } from "./page-checks";
import { resetAuthRateLimits } from "./rate-limits";

// Stage 14: the Content-Security-Policy and the other headers, and that nothing in the shop needs
// more than they allow.

const product = "/produkt/uchwyt-magnetyczny-na-pistolet-2-magazynki";
const mapScript = "https://furgonetka.pl/js/dist/map/map.js";

test.beforeEach(async () => {
  await resetAuthRateLimits();
});

const nonceIn = (policy: string | undefined) => /'nonce-([^']+)'/.exec(policy ?? "")?.[1];

test("sends the headers, a nonce only where a page is private, and keeps ISR", async ({
  request,
}) => {
  for (const path of ["/", "/sklep", product, "/regulamin", "/nie-ma-takiej-strony"]) {
    const headers = (await request.get(path)).headers();
    const policy = headers["content-security-policy"];
    expect(policy, path).toContain("frame-ancestors 'none'");
    expect(nonceIn(policy), path).toBeUndefined();
    expect(headers["strict-transport-security"], path).toBe("max-age=31536000");
    expect(headers["x-content-type-options"], path).toBe("nosniff");
    expect(headers["referrer-policy"], path).toBe("strict-origin-when-cross-origin");
    expect(headers["permissions-policy"], path).toContain("camera=()");
  }

  const cached = (await request.get(product)).headers();
  expect(cached["x-nextjs-cache"]).toBe("HIT");

  // A policy sent by a visitor never reaches a page, also not one that goes to the cache.
  const forged = "script-src 'nonce-forged'";
  for (const path of ["/", "/produkt/uchwyt-na-latarke"]) {
    const response = await request.get(path, {
      headers: { "content-security-policy": forged, "content-security-policy-report-only": forged },
    });
    expect(await response.text(), path).not.toContain("forged");
    expect(await (await request.get(path)).text(), path).not.toContain("forged");
  }

  // A missing file answers with a page as well.
  for (const path of ["/brand/nie-ma.png", "/media/nie-ma", "/api/nie-ma"]) {
    const response = await request.get(path);
    expect(response.status(), path).toBe(404);
    expect(response.headers()["content-security-policy"], path).toContain("default-src 'self'");
  }

  for (const path of ["/koszyk", "/logowanie", "/rejestracja", "/reset-hasla", "/nowe-haslo"]) {
    const [first, second] = [await request.get(path), await request.get(path)];
    const nonce = nonceIn(first.headers()["content-security-policy"]);
    expect(nonce, path).toBeTruthy();
    expect(nonceIn(second.headers()["content-security-policy"]), path).not.toBe(nonce);
    // Every script of the page carries it, apart from data and the theme, which goes by its hash.
    const scripts = (await first.text()).match(/<script[^>]*>/g) ?? [];
    const bare = scripts.filter(
      (tag) => !tag.includes(`nonce="${nonce}"`) && !/type="(text\/plain|application)/.test(tag),
    );
    expect(bare, path).toEqual([`<script id="theme-script">`]);
  }

  const order = (await request.get("/zamowienie/nie-ma")).headers();
  expect(order["referrer-policy"]).toBe("no-referrer");
});

test("runs no foreign inline script on a private page", async ({ page }) => {
  const { refused } = await watchPolicy(page);
  await page.goto("/logowanie");
  await page.evaluate(() => {
    const image = document.createElement("div");
    image.innerHTML = `<img src="/missing" onerror="window.__attacked = true">`;
    document.body.append(image);
  });
  await expect.poll(() => refused.length).toBeGreaterThan(0);
  expect(await page.evaluate(() => "__attacked" in window)).toBe(false);
});

test("sets the theme before the first paint under both policies", async ({ page }) => {
  const policy = await watchPolicy(page);
  await page.emulateMedia({ colorScheme: "light" });
  // Without the scripts of the shop, so nothing can correct a wrong theme later.
  await page.route("**/_next/static/**/*.js", (route) => route.abort());
  const html = page.locator("html");
  for (const path of ["/", "/koszyk"]) {
    await page.goto(path);
    await page.evaluate(() => localStorage.removeItem("theme"));
    await page.reload();
    await expect(html, path).toHaveClass(/\blight\b/);
    await page.evaluate(() => localStorage.setItem("theme", "dark"));
    await page.reload();
    await expect(html, path).toHaveClass(/\bdark\b/);
  }
  policy.expectNothingRefused();
});

async function stubMap(page: Page) {
  await page.route(mapScript, (route) =>
    route.fulfill({
      contentType: "application/javascript",
      body: `window.Furgonetka = { Map: class {
        constructor(options) { this.options = options; }
        show() { this.options.callback({ point: { code: "MCK03K" } }); }
      } };`,
    }),
  );
}

test("shops, chooses on the map and pays without a refusal", async ({ page }) => {
  const policy = await watchPolicy(page);
  await stubMap(page);
  await page.goto(product);
  await readJsonLd(page, "Product");
  await page.getByRole("button", { name: "Dodaj do koszyka", exact: true }).click();
  await expect(page.getByText(/Dodano do koszyka/)).toBeVisible();

  // Without a full load: the checkout works under the policy of the product page too.
  await page
    .getByRole("banner")
    .getByRole("link", { name: /Koszyk/ })
    .click();
  // The footer has a similar link, so the cart has to be there first. Its label is shorter on a phone.
  await expect(page).toHaveURL(/\/koszyk$/);
  await page
    .getByRole("main")
    .getByRole("link", { name: /dostaw\w* i płatnoś/i })
    .click();
  await expect(page).toHaveURL(/\/kasa$/);
  await page.getByRole("button", { name: "Wybierz na mapie" }).click();
  await expect(page.getByText("Paczkomat MCK03K, Fikcyjna 5, 30-001 Kraków")).toBeVisible();

  // And under its own.
  await page.goto("/kasa");
  await page.getByRole("button", { name: "Wybierz na mapie" }).click();
  await expect(page.getByText("Paczkomat MCK03K, Fikcyjna 5, 30-001 Kraków")).toBeVisible();
  await fillContact(page);
  await page.getByRole("radio", { name: /Płatność online/ }).check();
  await acceptAndOrder(page);
  await expect(page).toHaveURL(/\/dev\/platnosc\//);
  await page.getByRole("button", { name: "Płatność udana" }).click();
  await expect(page).toHaveURL(orderPage);
  policy.expectNothingRefused();
});

test("sends photos and edits a product without a refusal", async ({ page }) => {
  test.setTimeout(120_000);
  const policy = await watchPolicy(page);
  await page.goto("/na-zamowienie");
  await page.locator('input[type="file"]').setInputFiles([await testPhoto("szafa.png", "#2288ee")]);
  await expect(page.getByText("szafa.png")).toBeVisible();

  await signedInAdmin(page, "admin-policy");
  await page.goto("/admin/produkty/nowy");
  const editor = page.getByRole("textbox", { name: "Opis", exact: true });
  await editor.click();
  await page.getByRole("button", { name: "Pogrubienie" }).click();
  await page.keyboard.type("mocno");
  await expect(editor.locator("strong")).toHaveText("mocno");
  await page.locator('input[type="file"]').setInputFiles([await testPhoto("a.png", "#2288ee")]);
  const photo = page.getByRole("listitem", { name: "Zdjęcie 1" }).locator("img").first();
  await expect
    .poll(() => photo.evaluate((image: HTMLImageElement) => image.naturalWidth))
    .toBeGreaterThan(0);
  policy.expectNothingRefused();
});

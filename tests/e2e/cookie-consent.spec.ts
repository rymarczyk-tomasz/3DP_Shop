import { expect, type Page, test } from "@playwright/test";
import { e2eMeasurementId } from "./consent-state";
import { resetAuthRateLimits } from "./rate-limits";
import { expectNoSidewaysScroll } from "./page-checks";

// Google Analytics with a stub of its script. Real measurement is checked on staging.

const product = "/produkt/uchwyt-magnetyczny-na-pistolet-2-magazynki";

// A browser that has not chosen yet, unlike in the other suites (playwright.config.ts).
test.use({ storageState: { cookies: [], origins: [] } });

test.beforeEach(async () => {
  await resetAuthRateLimits();
});

async function watchGoogle(page: Page): Promise<string[]> {
  const requests: string[] = [];
  await page.route(/google-analytics\.com|googletagmanager\.com/, (route) => {
    requests.push(route.request().url());
    return route.fulfill({ contentType: "application/javascript", body: "" });
  });
  return requests;
}

const banner = (page: Page) => page.getByRole("region", { name: "Pliki cookies" });
const choose = (page: Page, name: string) =>
  banner(page).getByRole("button", { name, exact: true }).click();

const sent = (page: Page) =>
  page.evaluate(() =>
    (window.dataLayer ?? []).map((entry) => Array.from(entry as ArrayLike<unknown>)),
  );
const views = async (page: Page) =>
  (await sent(page))
    .filter(([command, name]) => command === "event" && name === "page_view")
    .map(([, , options]) => new URL((options as { page_location: string }).page_location).pathname);
const isPaused = (page: Page) =>
  page.evaluate(
    (id) => (window as unknown as Record<string, unknown>)[`ga-disable-${id}`],
    e2eMeasurementId,
  );

const consentCookie = async (page: Page) =>
  (await page.context().cookies()).find(({ name }) => name === "__Host-consent")?.value;

// A plain link, so the browser loads the whole page and sends the referrer.
async function followPlainLink(page: Page, href: string): Promise<void> {
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.evaluate((address) => {
    const link = Object.assign(document.createElement("a"), { href: address });
    document.body.append(link);
    link.click();
  }, href);
  await page.waitForURL(`**${href}`);
  await expect(page.getByRole("button", { name: "Ustawienia cookies" }).first()).toBeVisible();
}

test("loads nothing before the choice and nothing after a refusal", async ({ page }) => {
  const requests = await watchGoogle(page);
  await page.goto("/");
  await expect(banner(page)).toBeVisible();
  const [refuse, accept] = await Promise.all(
    ["Nie zgadzam się", "Zgadzam się"].map((name) =>
      banner(page).getByRole("button", { name, exact: true }).boundingBox(),
    ),
  );
  // Refusing is as easy as agreeing: next to it and of the same size.
  expect(refuse!.y).toBe(accept!.y);
  expect(refuse!.height).toBe(accept!.height);
  expect(Math.abs(refuse!.width - accept!.width)).toBeLessThan(1);

  await choose(page, "Nie zgadzam się");
  await expect(banner(page)).toBeHidden();
  await page.goto(product);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByRole("button", { name: "Ustawienia cookies" })).toBeVisible();
  await expect(banner(page)).toBeHidden();
  expect(await sent(page)).toEqual([]);
  expect(requests).toEqual([]);
});

test("measures public pages only, after a consent", async ({ page }) => {
  const requests = await watchGoogle(page);
  await page.goto("/sklep?utm_source=allegro&jan=1");
  await choose(page, "Zgadzam się");
  await expect(banner(page)).toBeHidden();
  await expect.poll(() => requests.length).toBe(1);

  const commands = await sent(page);
  const denied = {
    ad_storage: "denied",
    ad_user_data: "denied",
    ad_personalization: "denied",
    analytics_storage: "denied",
  };
  expect(commands[0]).toEqual(["consent", "default", denied]);
  expect(commands[1]).toEqual(["consent", "update", { analytics_storage: "granted" }]);
  expect(JSON.stringify(commands)).toContain("/sklep?utm_source=allegro");
  expect(JSON.stringify(commands)).not.toContain("jan");

  await page.getByRole("contentinfo").getByRole("link", { name: "Regulamin" }).click();
  await expect(page).toHaveURL(/\/regulamin$/);
  await expect.poll(() => views(page)).toEqual(["/sklep", "/regulamin"]);
  expect(await isPaused(page)).toBe(false);

  await page.getByRole("contentinfo").getByRole("link", { name: "Zaloguj się" }).click();
  await expect(page).toHaveURL(/\/logowanie$/);
  expect(await isPaused(page)).toBe(true);
  expect(await views(page)).toEqual(["/sklep", "/regulamin"]);

  await page.goBack();
  await expect(page).toHaveURL(/\/regulamin$/);
  await expect.poll(() => isPaused(page)).toBe(false);
});

test("lets the visitor withdraw the consent", async ({ page }) => {
  const requests = await watchGoogle(page);
  await page.goto("/polityka-cookies");
  await choose(page, "Zgadzam się");
  await expect.poll(() => requests.length).toBe(1);
  await page.evaluate(() => {
    document.cookie = "_ga=GA1.1.1; path=/";
    document.cookie = "_ga_E2E=GS1.1.1; path=/";
  });

  const open = page.getByRole("main").getByRole("button", { name: "Ustawienia cookies" });
  await open.click();
  await expect(banner(page)).toContainText("Teraz statystyki są włączone.");
  await expect(banner(page).getByRole("heading")).toBeFocused();
  await banner(page).getByRole("button", { name: "Zamknij" }).click();
  await expect(open).toBeFocused();

  await open.click();
  const reloaded = page.waitForEvent("load");
  await choose(page, "Nie zgadzam się");
  await reloaded;
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(banner(page)).toBeHidden();
  expect(await sent(page)).toEqual([]);
  expect(requests).toHaveLength(1);
  const names = (await page.context().cookies()).map(({ name }) => name);
  expect(names.filter((name) => name.startsWith("_ga"))).toEqual([]);
});

test("obeys a withdrawal in every tab, also when the server does not answer", async ({ page }) => {
  await watchGoogle(page);
  await page.goto("/");
  await choose(page, "Zgadzam się");
  const other = await page.context().newPage();
  await watchGoogle(other);
  await other.goto(product);
  await expect.poll(() => views(other)).toEqual([product]);

  let refused = 0;
  await page.context().route("**/api/consent", (route) => {
    refused += 1;
    return route.fulfill({ status: 503, body: "{}" });
  });
  await page.getByRole("contentinfo").getByRole("button", { name: "Ustawienia cookies" }).click();
  await choose(page, "Nie zgadzam się");
  await expect.poll(() => sent(page).catch(() => null)).toEqual([]);
  await expect.poll(() => sent(other).catch(() => null)).toEqual([]);
  // Once from each tab, so neither of them sends it after the server is back.
  await expect.poll(() => refused).toBe(2);

  // The next page tells the server again, and once it has the withdrawal, no more.
  await page.context().unroute("**/api/consent");
  const recorded = page.waitForResponse((response) => response.url().endsWith("/api/consent"));
  await page.goto("/regulamin");
  expect((await recorded).status()).toBe(200);
  await expect.poll(() => consentCookie(page)).toContain(".denied.");
  await expect(banner(page)).toBeHidden();
});

test("does not start after a full load from a private address", async ({ page }) => {
  const requests = await watchGoogle(page);
  await page.goto("/");
  await choose(page, "Zgadzam się");
  await expect.poll(() => requests.length).toBe(1);
  for (const address of ["/szukaj?q=jan", "/sklep?q=jan"]) {
    await page.goto(address);
    await followPlainLink(page, "/polityka-cookies");
    expect(await page.evaluate(() => document.referrer)).toContain(address);
    expect(await sent(page)).toEqual([]);
    await expect(page.locator('script[src*="googletagmanager"]')).toHaveCount(0);
  }

  // The cookies of an earlier visit go away also where the service has not started.
  await page.evaluate(() => void (document.cookie = "_ga=GA1.1.1; path=/"));
  await page.getByRole("main").getByRole("button", { name: "Ustawienia cookies" }).click();
  await choose(page, "Nie zgadzam się");
  await expect(banner(page)).toBeHidden();
  expect((await page.context().cookies()).map(({ name }) => name)).not.toContain("_ga");
});

test("a late answer in one tab does not undo a withdrawal in another", async ({ page }) => {
  await watchGoogle(page);
  await page.goto("/polityka-cookies");
  const other = await page.context().newPage();
  await watchGoogle(other);
  await other.goto("/regulamin");
  await expect(banner(other)).toBeVisible();

  const bodies: string[] = [];
  let answer = () => {};
  const held = new Promise<void>((resolve) => (answer = resolve));
  await page.context().route("**/api/consent", async (route) => {
    bodies.push(route.request().postData()!);
    if (bodies.length === 1) await held;
    await route.continue();
  });
  // Both tabs agree; the second one waits for its turn and then has nothing left to send.
  await choose(page, "Zgadzam się");
  await expect.poll(() => bodies.length).toBe(1);
  await choose(other, "Zgadzam się");
  answer();
  await expect(banner(page)).toBeHidden();
  await expect(banner(other)).toBeHidden();
  expect(bodies).toHaveLength(1);

  await page.getByRole("main").getByRole("button", { name: "Ustawienia cookies" }).click();
  await choose(page, "Nie zgadzam się");
  await expect.poll(() => sent(other).catch(() => null)).toEqual([]);
  await expect.poll(() => consentCookie(page)).toContain(".denied.");
  // One withdrawal, one record, although both tabs reloaded.
  await expect(other.getByRole("button", { name: "Ustawienia cookies" }).first()).toBeVisible();
  expect(bodies.filter((body) => body.includes("false"))).toHaveLength(1);
});

test("leaves no room for the banner on paper", async ({ page }) => {
  await page.goto("/regulamin");
  await expect(banner(page)).toBeVisible();
  await page.emulateMedia({ media: "print" });
  await expect(banner(page)).toBeHidden();
  await expect(page.locator("body")).toHaveCSS("padding-bottom", "0px");
});

test("never covers the focused link", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto("/kontakt");
  await expect(banner(page)).toBeVisible();
  const links = page.getByRole("contentinfo").getByRole("link");
  for (const link of await links.all()) {
    await link.focus();
    const bottom = await link.evaluate((element) => element.getBoundingClientRect().bottom);
    const top = await page
      .locator("[data-cookie-consent]")
      .evaluate((element) => element.getBoundingClientRect().top);
    expect(bottom).toBeLessThanOrEqual(top);
  }
});

test("starts nothing when the consent cannot be saved", async ({ page }) => {
  const requests = await watchGoogle(page);
  await page.route("**/api/consent", (route) => route.fulfill({ status: 503, body: "{}" }));
  await page.goto("/");
  await choose(page, "Zgadzam się");
  await expect(banner(page).getByRole("alert")).toContainText("Nie udało się zapisać wyboru");
  expect(requests).toEqual([]);
  await choose(page, "Nie zgadzam się");
  await expect(banner(page)).toBeHidden();
});

test("does not ask in the checkout and fits a small phone", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto("/koszyk");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(banner(page)).toBeHidden();
  await page.goto("/");
  await expect(banner(page)).toBeVisible();
  await expectNoSidewaysScroll(page);
  const box = await banner(page).boundingBox();
  expect(box!.height).toBeLessThan(640 * 0.6);
});

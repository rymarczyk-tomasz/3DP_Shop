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
  await page.goto("/szukaj?q=jan");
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
  // No search phrase anywhere.
  expect(JSON.stringify(commands)).not.toContain("jan");

  await page.getByRole("contentinfo").getByRole("link", { name: "Regulamin" }).click();
  await expect(page).toHaveURL(/\/regulamin$/);
  await expect.poll(() => views(page)).toEqual(["/szukaj", "/regulamin"]);
  expect(await isPaused(page)).toBe(false);

  await page.getByRole("contentinfo").getByRole("link", { name: "Zaloguj się" }).click();
  await expect(page).toHaveURL(/\/logowanie$/);
  expect(await isPaused(page)).toBe(true);
  expect(await views(page)).toEqual(["/szukaj", "/regulamin"]);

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

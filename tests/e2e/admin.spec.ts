import { expect, test } from "@playwright/test";
import { addWideOrders, signedInAdmin } from "./admin";
import { expectNoSidewaysScroll } from "./page-checks";
import { resetAuthRateLimits } from "./rate-limits";

// Stage 10a: the admin layout (sidebar, drawer on a phone, both themes) and the dashboard. One
// test, because every admin needs a fresh account with 2FA. Runs in every project; the viewport
// is set here, so the sidebar and the drawer are both checked everywhere.

test.beforeEach(async () => {
  await resetAuthRateLimits();
});

test("admin panel shows the dashboard with a sidebar on desktop and a drawer on a phone", async ({
  page,
}) => {
  // Registration, the e-mail link, 2FA setup and every check in one test: 17 s on WebKit alone.
  test.slow();
  await page.setViewportSize({ width: 1280, height: 900 });
  await signedInAdmin(page, "admin-panel");

  await test.step("the panel is closed to search engines", async () => {
    const response = await page.reload();
    expect(response?.headers()["x-robots-tag"]).toBe("noindex, nofollow");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    expect(response?.headers()["cache-control"]).toContain("no-store");
    // The API sends the same headers, whoever asks and whatever the answer is.
    const api = await page.request.get("/api/admin/orders");
    expect(api.headers()["x-robots-tag"]).toBe("noindex, nofollow");
    expect(api.headers()["cache-control"]).toContain("no-store");
  });

  await test.step("the sidebar holds the full menu", async () => {
    const nav = page.getByRole("navigation", { name: "Menu panelu" });
    await expect(nav).toBeVisible();
    await expect(nav.getByRole("link", { name: "Pulpit" })).toHaveAttribute("aria-current", "page");
    for (const label of [
      "Zamówienia",
      "Produkty",
      "Kategorie",
      "Poradnik",
      "Promocje i kody",
      "Klienci",
      "Newsletter",
      "Zapytania „na wymiar”",
      "Wysyłka i płatności",
      "Raporty",
      "Ustawienia sklepu",
    ]) {
      await expect(nav.getByText(label)).toBeVisible();
    }
    await expect(nav.getByRole("link")).toHaveCount(13);
    await expect(nav.getByRole("link", { name: "Zamówienia" })).toBeVisible();
    await expect(nav.getByRole("link", { name: "Produkty" })).toBeVisible();
    await expect(nav.getByRole("link", { name: "Kategorie" })).toBeVisible();
    await expect(nav.getByRole("link", { name: "Promocje i kody" })).toBeVisible();
    await expect(nav.getByRole("link", { name: "Zwroty i reklamacje" })).toBeVisible();
    await expect(nav.getByRole("link", { name: "Klienci" })).toBeVisible();
    await expect(nav.getByRole("link", { name: "Raporty" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Podgląd sklepu" })).toHaveAttribute("href", "/");
    await expect(page.getByRole("button", { name: "Otwórz menu panelu" })).toBeHidden();
  });

  await test.step("the dashboard shows the figures, the chart and the orders", async () => {
    await expect(page.getByRole("heading", { level: 1, name: "Dzień dobry" })).toBeVisible();
    for (const label of [
      "Sprzedaż · 30 dni",
      "Do wysłania",
      "Przelewy do potwierdzenia",
      "Zamówienia · 30 dni",
    ]) {
      await expect(page.getByText(label, { exact: true })).toBeVisible();
    }
    for (const heading of [
      "Sprzedaż – ostatnie 14 dni",
      "Do wydrukowania",
      "Ostatnie zamówienia",
    ]) {
      await expect(page.getByRole("heading", { level: 2, name: heading })).toBeVisible();
    }
  });

  await test.step("the list before the opening leads to the place of every item", async () => {
    // The seed is sample data, so there is always something left to do.
    await expect(
      page.getByRole("heading", { level: 2, name: "Zanim otworzysz sklep" }),
    ).toBeVisible();
    await expect(page.getByRole("link", { name: "Usuń przykładowe produkty" })).toHaveAttribute(
      "href",
      "/admin/produkty",
    );
    await expect(page.getByRole("link", { name: "Wpisz dane nadawcy" })).toHaveAttribute(
      "href",
      "/admin/wysylka/nadawca",
    );
  });

  await test.step("the theme switch works in the panel", async () => {
    const html = page.locator("html");
    const wasDark = await html.evaluate((element) => element.classList.contains("dark"));
    await page
      .getByRole("button", { name: wasDark ? "Włącz jasny motyw" : "Włącz ciemny motyw" })
      .click();
    await expect
      .poll(() => html.evaluate((element) => element.classList.contains("dark")))
      .toBe(!wasDark);
  });

  await test.step("at 360 px the menu moves to a drawer and nothing scrolls sideways", async () => {
    await page.setViewportSize({ width: 360, height: 780 });
    const wideOrders = await addWideOrders();
    try {
      await page.reload();
      await expect(page.getByRole("navigation", { name: "Menu panelu" })).toBeHidden();
      await expect(page.getByText("Konstantynopolitańczykiewiczowski J.").first()).toBeVisible();
      await expectNoSidewaysScroll(page);
    } finally {
      await wideOrders.remove();
    }
    const home = await page.getByRole("link", { name: "Pulpit panelu" }).boundingBox();
    expect(home?.height).toBeGreaterThanOrEqual(44);

    await page.getByRole("button", { name: "Otwórz menu panelu" }).click();
    const drawer = page.getByRole("dialog", { name: "Panel sklepu" });
    await expect(drawer.getByRole("link", { name: "Pulpit" })).toBeVisible();
    await expect(drawer.getByRole("button", { name: "Wyloguj się" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(drawer).toBeHidden();
  });

  await test.step("signing out closes the panel", async () => {
    await page.getByRole("button", { name: "Otwórz menu panelu" }).click();
    await page.getByRole("button", { name: "Wyloguj się" }).click();
    await expect(page).toHaveURL(/\/$/);
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/logowanie\?next=%2Fadmin$/);
  });
});

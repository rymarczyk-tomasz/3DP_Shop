import { expect, type Page, test } from "@playwright/test";
import { resetAuthRateLimits } from "./rate-limits";

// The checkout map with a stub of Furgonetka's script (playwright.config.ts sets
// E2E_MOCK_PICKUP_MAP, so the mock provider offers the map). The real widget is checked on
// staging with a real key (docs/PROMPTS.md, stage 15a).

const product = "/produkt/uchwyt-magnetyczny-na-pistolet-2-magazynki";
const mapScript = "https://furgonetka.pl/js/dist/map/map.js";

// Stands in for window.Furgonetka.Map: records the options and offers one button per point.
// The colour is a fixed test value, not a design token: the stub is not part of the shop.
const stubScript = `
window.Furgonetka = {
  Map: class {
    constructor(options) { this.options = options; window.__furgonetkaMapOptions = options; }
    show() {
      const dialog = document.createElement("div");
      dialog.setAttribute("role", "dialog");
      dialog.setAttribute("aria-label", "Atrapa mapy Furgonetki");
      // A full-screen overlay, like Furgonetka's own modal, above the sticky order bar.
      dialog.style.cssText = "position:fixed;inset:0;z-index:2147483647;background:#fff;display:flex;flex-direction:column;gap:16px;padding:48px 16px";
      for (const code of ["MCK03K", "NOTLOCKER"]) {
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = "Atrapa: " + code;
        button.onclick = () => {
          dialog.remove();
          this.options.callback({ point: { code, name: code, type: "inpost" } });
        };
        dialog.append(button);
      }
      document.body.append(dialog);
    }
  },
};`;

async function goToCheckout(page: Page) {
  await page.goto(product);
  await page.getByRole("button", { name: "Dodaj do koszyka", exact: true }).click();
  await expect(page.getByText(/Dodano do koszyka/)).toBeVisible();
  await page.goto("/kasa");
  await expect(page.getByRole("heading", { level: 1, name: "Dostawa i płatność" })).toBeVisible();
}

// Orders from every project come from one address; start below the hourly limit.
test.beforeEach(async () => {
  await resetAuthRateLimits();
});

test.describe("checkout pickup map", () => {
  test("loads the map only on click, checks the point and places the order", async ({ page }) => {
    let scriptRequests = 0;
    await page.route(mapScript, (route) => {
      scriptRequests += 1;
      return route.fulfill({ contentType: "application/javascript", body: stubScript });
    });
    await goToCheckout(page);
    expect(scriptRequests).toBe(0);

    await page.getByRole("button", { name: "Wybierz na mapie" }).click();
    const map = page.getByRole("dialog", { name: "Atrapa mapy Furgonetki" });
    await expect(map).toBeVisible();
    expect(scriptRequests).toBe(1);
    const options = await page.evaluate(() => {
      const value = (window as unknown as { __furgonetkaMapOptions: Record<string, unknown> })
        .__furgonetkaMapOptions;
      return { ...value, callback: undefined, closeModalCallback: undefined };
    });
    expect(options).toMatchObject({
      apiKey: "e2e-mock-map-key",
      courierServices: ["inpost"],
      availableServiceTypes: ["parcel_machine"],
      env: "sandbox",
      locale: "pl",
    });

    await map.getByRole("button", { name: "Atrapa: MCK03K" }).click();
    await expect(page.getByText("Paczkomat MCK03K, Fikcyjna 5, 30-001 Kraków")).toBeVisible();

    await page.getByLabel("Imię i nazwisko").fill("Jan Testowy");
    await page.getByLabel("E-mail", { exact: true }).fill(`e2e.map.${Date.now()}@example.com`);
    await page.getByLabel("Telefon").fill("600 100 200");
    await page.getByRole("radio", { name: /Przelew tradycyjny/ }).check();
    await page.getByRole("checkbox", { name: /Akceptuję regulamin/ }).check();
    await page.getByRole("button", { name: "Zamawiam i płacę" }).filter({ visible: true }).click();
    await expect(page).toHaveURL(/\/zamowienie\/[A-Za-z0-9_-]{43}$/);
    await expect(page.getByText("Paczkomat MCK03K, Fikcyjna 5, 30-001 Kraków")).toBeVisible();
  });

  test("refuses a point the broker does not confirm as a locker", async ({ page }) => {
    await page.route(mapScript, (route) =>
      route.fulfill({ contentType: "application/javascript", body: stubScript }),
    );
    await goToCheckout(page);
    await page.getByRole("button", { name: "Wybierz na mapie" }).click();
    await page.getByRole("button", { name: "Atrapa: NOTLOCKER" }).click();
    await expect(
      page.getByRole("alert").filter({ hasText: "Ten punkt to nie paczkomat" }),
    ).toBeVisible();
    await expect(page.getByText("Paczkomat: nie wybrano")).toBeVisible();
  });

  test("falls back to the list when the map script does not load", async ({ page }) => {
    await page.route(mapScript, (route) => route.abort());
    await goToCheckout(page);
    await page.getByRole("button", { name: "Wybierz na mapie" }).click();
    await expect(
      page.getByRole("alert").filter({ hasText: "Nie udało się wczytać mapy" }),
    ).toBeVisible();

    await page.getByRole("button", { name: "Szukaj na liście" }).click();
    const dialog = page.getByRole("dialog", { name: "Wybierz paczkomat" });
    await dialog.getByLabel("Szukaj paczkomatu").fill("Kraków");
    await dialog.getByRole("button", { name: "Wybierz Paczkomat MCK03K" }).click();
    await expect(page.getByText("Paczkomat MCK03K, Fikcyjna 5, 30-001 Kraków")).toBeVisible();
  });
});

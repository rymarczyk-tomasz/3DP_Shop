import { expect, type Page, test } from "@playwright/test";

// Seed data: 59,99 zł, limit 10. The seeded free shipping threshold is 200 zł.
const fullProduct = "/produkt/uchwyt-magnetyczny-na-pistolet-2-magazynki";
const fullProductName = "Uchwyt magnetyczny na pistolet + 2 magazynki";
const saleProduct = "/produkt/uchwyt-na-latarke";

// formatPLN puts a non-breaking space before "zł".
const price = (text: string) => new RegExp(text.replace(/ zł/g, "\\szł"));

async function addFromProductPage(page: Page, path: string) {
  await page.goto(path);
  await page.getByRole("button", { name: "Dodaj do koszyka", exact: true }).click();
  await expect(page.getByText(/Dodano do koszyka/)).toBeVisible();
}

// Guards the HTTPS proxy setup. Over plain http WebKit drops the cart cookie, so a quiet switch
// back to http would leave the Safari projects testing an empty cart.
test.describe("e2e transport", () => {
  test("runs over HTTPS", ({ baseURL }) => {
    expect(baseURL).toMatch(/^https:\/\//);
  });

  test("receives the __Host-cart cookie with Secure and sends it back", async ({ page }) => {
    await page.goto(fullProduct);
    const [response] = await Promise.all([
      page.waitForResponse(
        async (item) =>
          item.request().method() === "POST" &&
          ((await item.headerValue("set-cookie")) ?? "").includes("__Host-cart="),
      ),
      page.getByRole("button", { name: "Dodaj do koszyka", exact: true }).click(),
    ]);
    expect((await response.headerValue("set-cookie")) ?? "").toMatch(/;\s*Secure/i);

    const [request] = await Promise.all([
      page.waitForRequest((item) => item.url().endsWith("/koszyk")),
      page.goto("/koszyk"),
    ]);
    expect((await request.allHeaders()).cookie ?? "").toContain("__Host-cart=");
  });
});

test.describe("cart", () => {
  test("adds a product, changes the quantity, applies a code and empties the cart", async ({
    page,
  }) => {
    await addFromProductPage(page, fullProduct);
    await expect(page.getByRole("link", { name: "Koszyk, liczba produktów: 1" })).toBeVisible();

    await page.getByRole("link", { name: "Przejdź do koszyka" }).click();
    await expect(page).toHaveURL(/\/koszyk$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(/Twój koszyk\s*\(1\)/);
    await expect(page.locator('head meta[name="robots"]')).toHaveAttribute("content", /noindex/);

    const line = page.getByRole("listitem").filter({ hasText: fullProductName });
    await line.getByRole("button", { name: `Zwiększ ilość: ${fullProductName}` }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(/\(2\)/);
    await expect(page.getByText(price("Brakuje 80,02 zł do darmowej dostawy"))).toBeVisible();

    // 10% of 119,98 zł is 11,998 zł, which rounds half-up to 12,00 zł.
    await page.getByLabel("Kod rabatowy").fill("witaj10");
    await page.getByRole("button", { name: "Użyj" }).click();
    await expect(page.getByText("Kod WITAJ10 jest aktywny.")).toBeVisible();
    await expect(page.getByText(price("−12,00 zł")).first()).toBeVisible();
    await expect(page.getByText(price("107,98 zł")).first()).toBeVisible();
    // The threshold counts after the discount.
    await expect(page.getByText(price("Brakuje 92,02 zł do darmowej dostawy"))).toBeVisible();
    await expect(page.getByText("Liczone od kwoty po rabacie.")).toBeVisible();

    await line.getByRole("button", { name: `Usuń z koszyka: ${fullProductName}` }).click();
    await expect(page.getByRole("heading", { name: "Koszyk jest pusty" })).toBeVisible();
  });

  test("does not apply a code to products on sale", async ({ page }) => {
    await addFromProductPage(page, saleProduct);
    await page.goto("/koszyk");
    await page.getByLabel("Kod rabatowy").fill("WITAJ10");
    await page.getByRole("button", { name: "Użyj" }).click();
    await expect(page.getByText(/Nie łączy się z promocjami/)).toBeVisible();
  });

  test("keeps the cart after a reload and shows the count in the header", async ({ page }) => {
    await addFromProductPage(page, fullProduct);
    await page.goto("/");
    await expect(page.getByRole("link", { name: "Koszyk, liczba produktów: 1" })).toBeVisible();
  });

  test("sets the cart cookie as httpOnly, Secure and __Host-", async ({ page }) => {
    await page.goto(fullProduct);
    // The server's Set-Cookie header, because browsers differ in how they report stored cookies.
    const [response] = await Promise.all([
      page.waitForResponse(
        async (item) =>
          item.request().method() === "POST" &&
          ((await item.headerValue("set-cookie")) ?? "").includes("__Host-cart="),
      ),
      page.getByRole("button", { name: "Dodaj do koszyka", exact: true }).click(),
    ]);
    const setCookie = (await response.headerValue("set-cookie")) ?? "";
    const attributes = setCookie.split(";").map((part) => part.trim().toLowerCase());
    expect(attributes).toEqual(
      expect.arrayContaining(["httponly", "secure", "samesite=lax", "path=/"]),
    );
    expect(attributes.some((part) => part.startsWith("domain="))).toBe(false);
  });

  test("shows an empty cart without a cookie", async ({ page }) => {
    await page.goto("/koszyk");
    await expect(page.getByRole("heading", { name: "Koszyk jest pusty" })).toBeVisible();
  });
});

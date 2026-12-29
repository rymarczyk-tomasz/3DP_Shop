import { expect, test } from "@playwright/test";
import {
  canonicalOf,
  expectNoSidewaysScroll,
  readJsonLd,
  robotsOf,
  waitForHydratedHead,
} from "./page-checks";

const pageHeadings = { name: "Wszystkie produkty", level: 1 } as const;

test("the hero leads to all the products", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("main").getByRole("link", { name: "Zobacz uchwyty" }).click();

  await expect(page).toHaveURL(/\/sklep$/);
  await expect(page.getByRole("heading", pageHeadings)).toBeVisible();
});

test("lists products of every category with metadata and structured data", async ({ page }) => {
  await page.goto("/sklep");

  await expect(page.locator("h1")).toHaveCount(1);
  for (const name of ["Stojak na 3 pistolety", "Organizer na amunicję", "Uchwyt na latarkę"]) {
    await expect(page.getByRole("main").getByRole("link", { name })).toBeVisible();
  }
  await expect(canonicalOf(page)).toHaveAttribute("href", /\/sklep$/);
  await expect(robotsOf(page)).toHaveCount(0);
  await readJsonLd(page, "BreadcrumbList");
  const list = await readJsonLd(page, "ItemList");
  expect(list.itemListElement).toHaveLength(await page.locator("main article").count());
});

test("sorts and filters like a category", async ({ page, request }) => {
  // A crawler sees one canonical whatever a browser does later: it is in the HTML of the server.
  const html = await (await request.get("/sklep?sort=cena-rosnaco&gotowe=1")).text();
  expect(html.match(/<link rel="canonical"/g)).toHaveLength(1);

  await page.goto("/sklep");
  await waitForHydratedHead(page);
  await page.getByRole("link", { name: "Cena rosnąco" }).click();
  await expect(page).toHaveURL(/\/sklep\?sort=cena-rosnaco$/);
  await expect(page.getByRole("heading", { level: 2 }).first()).toHaveText("Uchwyt na latarkę");

  await page.getByRole("link", { name: "Gotowe do wysyłki" }).click();
  await expect(page).toHaveURL(/gotowe=1/);
  await expect(page.getByRole("link", { name: "Stojak na 3 pistolety" })).toHaveCount(0);
  await expect(canonicalOf(page)).toHaveAttribute("href", /\/sklep$/);
  await expect(robotsOf(page)).toHaveAttribute("content", /noindex/);
});

test("has real status codes, a sitemap entry and fits a narrow screen", async ({
  page,
  request,
}) => {
  expect((await request.get("/sklep?page=99")).status()).toBe(404);
  expect(await (await request.get("/sitemap.xml")).text()).toContain("/sklep</loc>");

  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto("/sklep");
  await expectNoSidewaysScroll(page);
});

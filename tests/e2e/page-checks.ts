import { expect, type Page } from "@playwright/test";

// The page fits the screen: nothing sticks out to the side. `path` names the page in the failure
// of a test that visits many.
export async function expectNoSidewaysScroll(page: Page, path = "the page") {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow, `${path} is wider than the screen`).toBeLessThanOrEqual(0);
}

type JsonLdBlock = Record<string, unknown>;

// The structured data of one type; fails when the page has none.
export async function readJsonLd(page: Page, type: string): Promise<JsonLdBlock> {
  const blocks = await page.locator('script[type="application/ld+json"]').allTextContents();
  const block = blocks
    .map((text) => JSON.parse(text) as JsonLdBlock)
    .find((data) => data["@type"] === type);
  expect(block, `JSON-LD ${type}`).toBeDefined();
  return block as JsonLdBlock;
}

// Waits until React has taken over the tags in <head>. A link clicked before that leaves the tags of
// the first page in the browser next to those of the new one (docs/SEO.md, section 3). The marker
// is React's own; there is no public sign of it.
export async function waitForHydratedHead(page: Page) {
  await expect
    .poll(() =>
      canonicalOf(page).evaluate((link) =>
        Object.keys(link).some((key) => key.startsWith("__reactFiber$")),
      ),
    )
    .toBe(true);
}

export const canonicalOf = (page: Page) => page.locator('head link[rel="canonical"]');
export const robotsOf = (page: Page) => page.locator('head meta[name="robots"]');

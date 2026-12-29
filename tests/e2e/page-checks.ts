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

export const canonicalOf = (page: Page) => page.locator('head link[rel="canonical"]');
export const robotsOf = (page: Page) => page.locator('head meta[name="robots"]');

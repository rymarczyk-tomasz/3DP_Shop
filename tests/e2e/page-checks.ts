import AxeBuilder from "@axe-core/playwright";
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

// Waits until React has taken over the tags in <head>. A link clicked before that leaves the tags
// of the first page in the browser next to those of the new one (docs/SEO.md, section 3). The
// marker is React's own; there is no public sign of it.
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

// WCAG 2.1 AA as far as a tool can check it, in both themes. Call it with reduced motion, so no
// colour is halfway through a transition.
export async function expectAccessible(page: Page, name: string) {
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    await expect(page.locator("html")).toHaveClass(new RegExp(`\\b${colorScheme}\\b`));
    const { violations } = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    const found = violations.map(({ id, nodes }) => ({
      id,
      nodes: nodes.map(({ target, failureSummary }) => `${target.join(" ")}: ${failureSummary}`),
    }));
    expect.soft(found, `${name}, ${colorScheme}`).toEqual([]);
  }
}

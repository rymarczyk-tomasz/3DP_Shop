import { expect, type Page } from "@playwright/test";

// The page fits the screen: nothing sticks out to the side. `path` names the page in the failure
// of a test that visits many.
export async function expectNoSidewaysScroll(page: Page, path = "the page") {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow, `${path} is wider than the screen`).toBeLessThanOrEqual(0);
}

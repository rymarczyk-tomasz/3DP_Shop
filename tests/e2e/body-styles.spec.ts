import { expect, test, type Page } from "@playwright/test";

const issue = "https://github.com/rymarczyk-tomasz/3DP_Shop/issues/5";

const darkThemeBody = {
  backgroundColor: "rgb(14, 16, 19)",
  color: "rgb(232, 234, 237)",
};

// A Playwright screenshot refreshes the stale styles from issue #5, so this reads them without one.
function bodyStyles(page: Page) {
  return page.evaluate(() => {
    const { backgroundColor, color } = getComputedStyle(document.body);
    return { backgroundColor, color };
  });
}

test.use({ colorScheme: "dark" });

test.describe("body styles", () => {
  for (const path of ["/", "/dev/ui"]) {
    test(`come from the theme on ${path}`, async ({ page }, testInfo) => {
      // Seen only with WebKit on Windows; Linux in CI runs this as a normal test. Since e2e runs
      // over HTTPS the stale styles show up in about 2 of 6 runs instead of every run, so the
      // result here proves nothing either way. Issue #5 stays open for the real iPhone check.
      test.skip(
        path === "/dev/ui" && testInfo.project.name === "iPhone 15" && process.platform === "win32",
        issue,
      );

      await page.goto(path);

      await expect.poll(() => bodyStyles(page), { timeout: 2_000 }).toEqual(darkThemeBody);
    });
  }
});

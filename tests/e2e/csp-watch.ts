import { expect, type Page } from "@playwright/test";

// Collects what the Content-Security-Policy of a page refused. Call before the first goto(). The
// list survives navigations, because it is kept here and not in the page.
export async function watchPolicy(page: Page) {
  const refused: string[] = [];
  await page.exposeFunction("__reportViolation", (text: string) => {
    refused.push(text);
  });
  await page.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", (event) => {
      const { effectiveDirective, blockedURI, sourceFile, lineNumber, sample } = event;
      const report = (window as unknown as { __reportViolation: (text: string) => void })
        .__reportViolation;
      report(
        `${effectiveDirective} ${blockedURI} on ${location.pathname} (${sourceFile}:${lineNumber}) ${sample}`,
      );
    });
  });
  return {
    refused,
    expectNothingRefused: () => expect(refused).toEqual([]),
  };
}

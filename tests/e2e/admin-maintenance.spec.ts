import { expect, test } from "@playwright/test";
import { signedInAdmin, withSettingsToItself } from "./admin";
import { expectNoSidewaysScroll } from "./page-checks";
import { resetAuthRateLimits } from "./rate-limits";

// The maintenance mode in the panel. The shop is never closed here: the other specs use it at the
// same time. Closing it is in tests/unit/shop-closed.test.ts and
// tests/integration/admin-maintenance.test.ts.

test.beforeEach(async () => {
  await resetAuthRateLimits();
});

test("admin prepares the text of the maintenance mode", async ({ page }) => {
  test.slow();
  await withSettingsToItself(async () => {
    await signedInAdmin(page, "admin-maintenance");
    await page.goto("/admin/ustawienia");
    await page.getByRole("link", { name: "Otwórz tryb serwisowy" }).click();
    await expect(page.getByRole("heading", { name: "Tryb serwisowy", level: 1 })).toBeVisible();
    await expect(page.getByRole("switch", { name: "Tryb serwisowy włączony" })).not.toBeChecked();
    await expect(page.getByLabel("Link do podglądu")).toHaveCount(0);

    await page.getByLabel("Komunikat dla klientów (opcjonalnie)").fill("Wracamy jutro.");
    await page.getByRole("button", { name: "Zapisz zmiany" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Zapisano zmiany." })).toBeVisible();
    await page.reload();
    await expect(page.getByLabel("Komunikat dla klientów (opcjonalnie)")).toHaveValue(
      "Wracamy jutro.",
    );
    await page.setViewportSize({ width: 360, height: 780 });
    await expectNoSidewaysScroll(page, "the maintenance mode at 360 px");
  });
});

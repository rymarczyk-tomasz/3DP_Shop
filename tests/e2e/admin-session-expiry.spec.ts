import { expect, test } from "@playwright/test";
import { signIn } from "./accounts";
import { runOnE2eDatabase, signedInAdmin } from "./admin";
import { resetAuthRateLimits } from "./rate-limits";

// The panel closes 8 hours after sign-in, while the session itself lives longer. The sign-in page
// used to send such an admin back to the panel, and the two redirected to each other without end.

test.beforeEach(async () => {
  await resetAuthRateLimits();
});

test("asks an admin to sign in again after 8 hours", async ({ page }) => {
  test.slow();
  const { email } = await signedInAdmin(page, "session-expiry");
  await runOnE2eDatabase(
    `UPDATE "session" SET "createdAt" = now() - interval '9 hours'
     WHERE "userId" = (SELECT "id" FROM "user" WHERE "email" = $1)`,
    [email],
  );

  await page.goto("/admin");
  await expect(page).toHaveURL(/\/logowanie\?next=%2Fadmin&wygasla=1$/);
  await expect(page.getByText("Sesja wygasła. Zaloguj się ponownie.")).toBeVisible();

  await signIn(page, email);
  await expect(page).toHaveURL(/\/logowanie\/weryfikacja/);
});

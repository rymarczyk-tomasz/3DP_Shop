import { expect, test } from "@playwright/test";
import { newEmail, password, signIn } from "./accounts";
import { runOnE2eDatabase, signedInAdmin, totp, withSettingsToItself } from "./admin";
import { expectEmail, linkIn } from "./mailpit";
import { expectNoSidewaysScroll } from "./page-checks";
import { resetAuthRateLimits } from "./rate-limits";

// Stage 12b-2: the details of the shop, the account for bank transfers, the legal texts and the
// address of the admin. Runs in every project; the viewport is set here. Refused codes, replayed
// links and versions are in tests/integration/admin-settings.test.ts.

test.beforeEach(async () => {
  await resetAuthRateLimits();
});

test("admin edits the details, the legal texts, the account and the login", async ({
  page,
  context,
  browser,
}) => {
  test.setTimeout(420_000);
  await page.setViewportSize({ width: 1440, height: 1000 });

  await withSettingsToItself(async () => {
    const { email, secret } = await signedInAdmin(page, "admin-settings");
    const shop = await context.newPage();
    const footer = shop.getByRole("contentinfo");
    const openSettings = async () => {
      await page
        .getByRole("navigation", { name: "Menu panelu" })
        .getByRole("link", { name: "Ustawienia" })
        .click();
      await expect(page).toHaveURL(/\/admin\/ustawienia$/);
    };
    const save = async () => {
      await page.getByRole("button", { name: "Zapisz zmiany" }).click();
      await expect(page.getByRole("status").filter({ hasText: "Zapisano zmiany." })).toBeVisible();
    };
    const expectToFit = async (name: string) => {
      for (const width of [1280, 768, 360]) {
        await page.setViewportSize({ width, height: 780 });
        await expectNoSidewaysScroll(page, `${name} at ${width} px`);
      }
      await page.setViewportSize({ width: 1440, height: 1000 });
    };

    await openSettings();
    const contactEmail = page.getByLabel("E-mail", { exact: true });
    const companyName = page.getByLabel("Pełna nazwa firmy");
    const nip = page.getByLabel("NIP", { exact: true });
    // The company comes first in the form; the producer has an address of its own.
    const companyAddress = (label: string) => page.getByLabel(label).first();
    const producerFields = [
      page.getByLabel("Nazwa producenta lub marki"),
      ...["Ulica i numer", "Kod pocztowy", "Miejscowość"].map((label) =>
        page.getByLabel(label).nth(1),
      ),
      page.getByLabel("E-mail producenta"),
    ];
    const before = {
      contactEmail: await contactEmail.inputValue(),
      notifications: await page.getByLabel("Adresy e-mail").inputValue(),
    };

    await test.step("the form says what is wrong", async () => {
      await companyName.fill("Firma Testowa e2e");
      await nip.fill("1234563217");
      await page.getByRole("button", { name: "Zapisz zmiany" }).click();
      await expect(nip).toBeFocused();
      await expect(nip).toHaveAttribute("aria-invalid", "true");
    });

    await test.step("a save shows in the shop at once, without empty places", async () => {
      await nip.fill("123-456-32-18");
      await companyAddress("Ulica i numer").fill("Fikcyjna 7");
      await companyAddress("Kod pocztowy").fill("00-001");
      await companyAddress("Miejscowość").fill("Warszawa");
      await contactEmail.fill("e2e.kontakt@example.com");
      await page.getByLabel("Adresy e-mail").fill("");
      await save();
      await shop.goto("/kontakt");
      await expect(footer).toContainText("Firma Testowa e2e");
      await expect(footer).toContainText("e2e.kontakt@example.com");
      await expect(shop.getByRole("main")).toContainText("e2e.kontakt@example.com");

      const missing = page.getByText(/Brakuje danych producenta/);
      await shop.goto("/produkt/uchwyt-magnetyczny-na-pistolet-2-magazynki");
      await expect(shop.getByText("Bezpieczeństwo produktu")).toHaveCount(0);
      await expect(missing).toBeVisible();
      await page.getByRole("button", { name: "Wpisz dane firmy i kontakt" }).click();
      await expect(missing).toHaveCount(0);
      await expect(producerFields[4]!).toHaveValue("e2e.kontakt@example.com");
      await producerFields[0]!.fill("Producent z testu e2e");
      await producerFields[4]!.fill("e2e.producent@example.com");
      await save();
      await shop.reload();
      await expect(shop.getByRole("heading", { name: "Bezpieczeństwo produktu" })).toBeVisible();
      await expect(shop.getByRole("main")).toContainText("Producent z testu e2e");
      await expect(shop.getByRole("main")).toContainText("Fikcyjna 7, 00-001 Warszawa");

      await contactEmail.fill("");
      await save();
      for (const path of ["/kontakt", "/regulamin", "/polityka-prywatnosci"]) {
        await shop.goto(path);
        await expect(shop.locator("body")).not.toContainText("e2e.kontakt@example.com");
        await expect(shop.locator("body")).not.toContainText(/\[[A-ZĄĆĘŁŃÓŚŹŻ]/);
      }
    });
    await test.step("the e-mails about new orders can be turned off", async () => {
      const newOrders = page.getByRole("switch", { name: /E-mail o każdym nowym zamówieniu/ });
      await expect(newOrders).toBeChecked();
      await newOrders.click();
      await save();
      await page.reload();
      await expect(newOrders).not.toBeChecked();
    });
    await expectToFit("the settings");

    await test.step("a legal text reaches customers only when it is published", async () => {
      // The menu of the panel has a link of the same name, to the returns.
      await page.getByRole("main").getByRole("link", { name: "Zwroty i reklamacje" }).click();
      await expect(page).toHaveURL(/\/admin\/ustawienia\/dokumenty\/zwroty$/);
      const editor = page.getByRole("textbox", { name: "Treść" });
      // The editor notices a selection a moment later, and the iPhone profile has no Ctrl+A.
      await expect(async () => {
        await editor.selectText();
        await page.keyboard.press("Backspace");
        await expect(editor).toHaveText("", { timeout: 500 });
      }).toPass({ timeout: 10_000 });
      await page.keyboard.type("Tekst zwrotów z testu e2e.");
      await expect(editor).toHaveText("Tekst zwrotów z testu e2e.");
      await expect(page.getByRole("button", { name: "Opublikuj" })).toBeDisabled();
      await save();
      await shop.goto("/zwroty");
      await expect(shop.getByText("Tekst zwrotów z testu e2e.")).toHaveCount(0);
      await expect(shop.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);

      await page.getByRole("button", { name: "Opublikuj" }).click();
      await page.getByRole("dialog").getByRole("button", { name: "Opublikuj" }).click();
      await expect(page.getByText("Opublikowano nową wersję.")).toBeVisible();
      await expect(page.getByText("obowiązuje")).toBeVisible();
      await shop.reload();
      await expect(shop.getByText("Tekst zwrotów z testu e2e.")).toBeVisible();
      await expect(shop.locator('meta[name="robots"][content*="noindex"]')).toHaveCount(0);
      await expectToFit("the legal text");
    });

    await test.step("the account for transfers needs the password and a code", async () => {
      await openSettings();
      await page.getByRole("link", { name: "Zmień konto" }).click();
      await page.getByLabel("Odbiorca").fill("Firma Testowa e2e");
      await page.getByLabel("Numer konta").fill("83 1010 1023 0000 2613 9510 0001");
      await page.getByLabel("Hasło do panelu").fill("Nie-to-haslo-1");
      await page.getByLabel(/^Kod z aplikacji/).fill(totp(secret));
      await page.getByRole("button", { name: "Zapisz konto" }).click();
      await expect(page.getByText(/Sprawdź numer konta/)).toBeVisible();
      await page.getByLabel("Numer konta").fill("83 1010 1023 0000 2613 9510 0000");
      await page.getByRole("button", { name: "Zapisz konto" }).click();
      await expect(page.getByText(/Hasło albo kod z aplikacji się nie zgadza/)).toBeVisible();

      await page.getByLabel("Hasło do panelu").fill(password);
      await page.getByLabel(/^Kod z aplikacji/).fill(totp(secret));
      await page.getByRole("button", { name: "Zapisz konto" }).click();
      await expect(page.getByText("Zapisano konto. Wysłaliśmy powiadomienie")).toBeVisible();
      await expect(page.getByLabel("Hasło do panelu")).toHaveValue("");
      await expectEmail(email, "Zmieniono konto do przelewów w sklepie 3DP");
      await expectToFit("the bank account");
    });

    // The database is put back afterwards; this also refreshes the shop in the cache.
    await test.step("the settings go back to what they were", async () => {
      await runOnE2eDatabase(
        `DELETE FROM "LegalDocumentVersion"
         WHERE "publishedBy" = (SELECT "id" FROM "user" WHERE "email" = $1)`,
        [email],
      );
      await openSettings();
      for (const field of [companyName, nip, ...producerFields]) await field.fill("");
      for (const label of ["Ulica i numer", "Kod pocztowy", "Miejscowość"]) {
        await companyAddress(label).fill("");
      }
      await contactEmail.fill(before.contactEmail);
      await page.getByLabel("Adresy e-mail").fill(before.notifications);
      await save();
      await shop.goto("/zwroty");
      await expect(shop.getByText("Tekst zwrotów z testu e2e.")).toHaveCount(0);
      await expect(footer).not.toContainText("Firma Testowa e2e");
    });

    await test.step("the login changes after the link and still needs the code", async () => {
      const next = newEmail("admin-settings-new");
      await page.getByRole("link", { name: "Zmień adres e-mail" }).click();
      await expect(page.getByText(email)).toBeVisible();
      await page.getByLabel("Nowy adres e-mail").fill(next);
      await page.getByLabel("Hasło do panelu").fill(password);
      // The code of the next half a minute: this one was used for the account.
      await page.getByLabel(/^Kod z aplikacji/).fill(totp(secret, Date.now() + 30_000));
      await page.getByRole("button", { name: "Wyślij link" }).click();
      await expect(page.getByText(/Wysłaliśmy link na nowy adres/)).toBeVisible();
      await expectToFit("the admin's e-mail");
      await expectEmail(email, "Prośba o zmianę adresu administratora 3DP");
      const link = await linkIn(
        await expectEmail(next, "Potwierdź nowy adres administratora 3DP"),
        "/admin/ustawienia/email/potwierdz",
      );

      // Without the session of the admin the link only leads to the sign-in page.
      const stranger = await browser.newPage();
      await stranger.goto(link);
      await expect(stranger).toHaveURL(/\/logowanie/);
      await stranger.close();

      await page.goto(link);
      await page.getByRole("button", { name: "Zmień adres" }).click();
      await expect(page.getByText(/Adres został zmieniony/)).toBeVisible();
      await expectEmail(email, "Adres administratora 3DP został zmieniony");
      await page.reload();
      await page.getByRole("button", { name: "Zmień adres" }).click();
      await expect(page.getByText(/Link wygasł, został już użyty/)).toBeVisible();

      const elsewhere = await browser.newPage();
      await elsewhere.goto("/logowanie?next=/admin");
      await signIn(elsewhere, next);
      await expect(elsewhere.getByLabel(/Kod/).first()).toBeVisible();
      await elsewhere.goto("/admin");
      await expect(elsewhere).toHaveURL(/\/logowanie/);
      await elsewhere.close();
    });
  });
});

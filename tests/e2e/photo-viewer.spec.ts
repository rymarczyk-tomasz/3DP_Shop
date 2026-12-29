import { expect, test, type Page } from "@playwright/test";
import { addProduct, addProductPhotos } from "./admin";
import { expectAccessible, expectNoSidewaysScroll } from "./page-checks";

// The full-screen photos of a product. The seeded products have none, so the test brings its own.

test("photos open on the whole screen and close where they were opened", async ({
  page,
  isMobile,
}) => {
  test.setTimeout(90_000);
  await page.emulateMedia({ reducedMotion: "reduce" });
  const product = await addProduct();
  try {
    await addProductPhotos(product.id, ["Przód", "Bok", "Tył"]);
    await page.goto(`/produkt/${product.slug}`);
    const open = page.getByRole("button", { name: /Powiększ zdjęcie/ });
    await open.click();
    const viewer = page.getByRole("dialog", { name: "Zdjęcie 1 z 3" });
    await expect(viewer).toBeVisible();
    await expectShown(page, "Przód");
    await expectAccessible(page, "photo viewer");
    await expectNoSidewaysScroll(page, "photo viewer");
    // Pinch zoom stays possible.
    const viewport = await page.locator('meta[name="viewport"]').getAttribute("content");
    expect(viewport).not.toMatch(/user-scalable|maximum-scale/);

    // Safari reports a position before the first photo while the strip springs back.
    await page
      .getByRole("dialog")
      .getByRole("list")
      .evaluate((list) => {
        Object.defineProperty(list, "scrollLeft", { value: -list.clientWidth, configurable: true });
        list.dispatchEvent(new Event("scroll"));
        Reflect.deleteProperty(list, "scrollLeft");
      });
    await expect(viewer).toBeVisible();

    if (!isMobile) {
      await page.keyboard.press("ArrowLeft");
      await expectShown(page, "Przód");
      await page.keyboard.press("ArrowRight");
      await expectShown(page, "Bok");
    } else {
      await page.getByRole("button", { name: "Następne zdjęcie" }).click();
      await expectShown(page, "Bok");
    }
    // What a finger does: the strip scrolls and the counter follows.
    await page
      .getByRole("dialog")
      .getByRole("list")
      .evaluate((list) => list.scrollTo({ left: 2 * list.clientWidth }));
    await expect(page.getByRole("dialog", { name: "Zdjęcie 3 z 3" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Następne zdjęcie" })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    await page.getByRole("button", { name: "Poprzednie zdjęcie" }).click();
    await expectShown(page, "Bok");

    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(open).toBeFocused();
    // The page keeps the photo that was looked at last.
    await expect(open).toHaveAccessibleName(/Bok/);
    await expect(page.getByRole("button", { name: "Pokaż zdjęcie 2" })).toHaveAttribute(
      "aria-current",
      "true",
    );
  } finally {
    await product.remove();
  }
});

async function expectShown(page: Page, alt: string) {
  const photo = page.getByRole("dialog").getByRole("img", { name: alt });
  await expect(photo).toBeInViewport({ ratio: 0.9 });
  await expect
    .poll(() => photo.evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth))
    .toBeGreaterThan(0);
}

import { describe, expect, it } from "vitest";
import {
  categories,
  discountCodes,
  products,
  shippingDispatch,
  shippingMethods,
  shippingSender,
} from "../../prisma/seed-data";
import { readAdminCredentials } from "../../prisma/seed-guards";
import { shippingDispatchSchema, shippingSenderSchema } from "@/lib/shipping/settings";

const categorySlugs = categories.map((category) => category.slug);

describe("seed data", () => {
  it("has the four shop categories", () => {
    expect(categorySlugs).toEqual([
      "uchwyty-na-pistolety",
      "uchwyty-na-magazynki",
      "organizery",
      "akcesoria-strzeleckie",
    ]);
  });

  it("gives every category a subtitle, descriptions and an FAQ", () => {
    for (const category of categories) {
      expect(category.tileSubtitle).toBeTruthy();
      expect(category.description).toBeTruthy();
      expect(category.longDescription).toBeTruthy();
      expect(category.faqs.length).toBeGreaterThan(0);
    }
  });

  it("has unique product slugs and SKUs", () => {
    expect(new Set(products.map((product) => product.slug)).size).toBe(products.length);
    expect(new Set(products.map((product) => product.sku)).size).toBe(products.length);
  });

  it.each(products)("$slug is valid", (product) => {
    expect(Number.isSafeInteger(product.priceGross)).toBe(true);
    expect(product.priceGross).toBeGreaterThan(0);
    expect(categorySlugs).toContain(product.categorySlug);
    expect(product.description).toContain("wewnątrz szafy lub sejfu");
    expect(product.description).not.toMatch(/pod biurko/i);
  });

  it("gives every made-to-order product a lead time", () => {
    const madeToOrder = products.filter((product) => product.availability === "MADE_TO_ORDER");

    expect(madeToOrder.length).toBeGreaterThan(0);
    for (const product of madeToOrder) {
      expect(product.leadTimeDays).toBeGreaterThan(0);
    }
  });

  it("keeps ready products free of a lead time", () => {
    for (const product of products.filter(({ availability }) => availability === "READY")) {
      expect(product.leadTimeDays).toBeUndefined();
    }
  });

  it("excludes every magazine holder from the Google feed", () => {
    const magazineHolders = products.filter(({ name }) => /magazynk/i.test(name));

    expect(magazineHolders.length).toBeGreaterThan(0);
    for (const product of magazineHolders) {
      expect(product.googleFeedExcluded).toBe(true);
    }
  });

  it("has a sale below the regular price and a paused product", () => {
    const sales = products.filter(({ salePriceGross }) => salePriceGross !== undefined);

    expect(sales.length).toBeGreaterThan(0);
    for (const { salePriceGross, priceGross } of sales) {
      expect(salePriceGross).toBeLessThan(priceGross);
    }
    expect(products.some(({ salesPaused }) => salesPaused)).toBe(true);
  });

  it("relates products that exist", () => {
    const slugs = products.map(({ slug }) => slug);

    for (const { slug, relatedSlugs = [] } of products) {
      expect(relatedSlugs).not.toContain(slug);
      expect(slugs).toEqual(expect.arrayContaining(relatedSlugs));
    }
  });

  it("has a shipping method for every carrier", () => {
    expect(shippingMethods.map((method) => method.carrier).sort()).toEqual([
      "DPD",
      "INPOST_COURIER",
      "INPOST_LOCKER",
    ]);
  });

  it("has shipping settings the shipping module accepts", () => {
    expect(shippingSenderSchema.safeParse(shippingSender).success).toBe(true);
    expect(shippingDispatchSchema.safeParse(shippingDispatch).success).toBe(true);
  });

  it("has the discount codes from the specification", () => {
    expect(discountCodes).toEqual([
      { code: "WITAJ10", type: "PERCENT", value: 10, firstOrderOnly: true },
      { code: "DOSTAWA0", type: "FREE_SHIPPING", value: 0, firstOrderOnly: false },
    ]);
  });
});

describe("readAdminCredentials", () => {
  const strongPassword = "a-long-enough-password";

  it("normalises the e-mail", () => {
    const env = { ADMIN_EMAIL: " Admin@Example.com ", ADMIN_PASSWORD: strongPassword };

    expect(readAdminCredentials(env).email).toBe("admin@example.com");
  });

  it("requires both values", () => {
    expect(() => readAdminCredentials({ ADMIN_EMAIL: "admin@example.com" })).toThrow();
    expect(() => readAdminCredentials({ ADMIN_PASSWORD: strongPassword })).toThrow();
  });

  it("refuses the placeholder password in production", () => {
    const env = {
      NODE_ENV: "production",
      ADMIN_EMAIL: "admin@example.com",
      ADMIN_PASSWORD: "zmien_to_haslo",
    };

    expect(() => readAdminCredentials(env)).toThrow(".env.example");
  });

  it("refuses a short password in production but allows it in development", () => {
    const env = { ADMIN_EMAIL: "admin@example.com", ADMIN_PASSWORD: "short" };

    expect(() => readAdminCredentials({ ...env, NODE_ENV: "production" })).toThrow("characters");
    expect(readAdminCredentials({ ...env, NODE_ENV: "development" }).password).toBe("short");
  });

  it("never quotes the password in an error", () => {
    const env = { NODE_ENV: "production", ADMIN_EMAIL: "a@b.pl", ADMIN_PASSWORD: "secret-value" };

    expect(() => readAdminCredentials(env)).not.toThrow("secret-value");
  });
});

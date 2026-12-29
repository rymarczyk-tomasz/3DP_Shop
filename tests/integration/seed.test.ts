import { execSync } from "node:child_process";
import { afterAll, describe, expect, it } from "vitest";
import { auth } from "@/lib/auth";
import { fetchAllegroRating } from "@/lib/catalog/queries";
import { allegroRatingKey } from "@/lib/catalog/settings";
import { db } from "@/lib/db";
import { getEffectivePrice } from "@/lib/pricing/price-store";
import {
  allegroRating,
  categories,
  products,
  redirects,
  shippingMethods,
} from "../../prisma/seed-data";

const saleProducts = products.filter(({ salePriceGross }) => salePriceGross !== undefined);

async function snapshot() {
  const [
    users,
    accounts,
    categoryCount,
    productCount,
    images,
    faqs,
    priceHistory,
    methods,
    codes,
    articles,
    productRows,
  ] = await Promise.all([
    db.user.count(),
    db.account.count(),
    db.category.count(),
    db.product.count(),
    db.productImage.count(),
    db.faqItem.count(),
    db.priceHistory.count(),
    db.shippingMethod.count(),
    db.discountCode.count(),
    db.article.findMany({ orderBy: { slug: "asc" } }),
    db.product.findMany({
      orderBy: { slug: "asc" },
      select: { id: true, slug: true, priceGross: true, availability: true },
    }),
  ]);

  return {
    users,
    accounts,
    categoryCount,
    productCount,
    images,
    faqs,
    priceHistory,
    methods,
    codes,
    articles,
    productRows,
  };
}

function runSeed() {
  execSync("npx prisma db seed", { stdio: "pipe" });
}

afterAll(async () => {
  await db.$disconnect();
});

describe("seed", () => {
  it("loads the expected rows and repeats without changing them", async () => {
    runSeed();
    const first = await snapshot();

    expect(first.categoryCount).toBe(categories.length);
    expect(first.productCount).toBe(products.length);
    expect(first.images).toBe(0);
    expect(first.priceHistory).toBe(products.length + saleProducts.length);
    expect(first.methods).toBe(shippingMethods.length);
    expect(first.codes).toBe(2);

    runSeed();

    expect(await snapshot()).toEqual(first);
  });

  it("gives each product one open price range", async () => {
    const openRanges = await db.priceHistory.findMany({
      where: { validTo: null },
      include: { product: true },
    });

    expect(openRanges).toHaveLength(products.length);
    for (const range of openRanges) {
      expect(range.source).toBe(range.product.salePriceGross ? "PRODUCT_SALE" : "BASE");
      expect(range.effectiveGross).toBe(range.product.salePriceGross ?? range.product.priceGross);
      expect(range.regularGross).toBe(range.product.priceGross);
    }
  });

  it("gives the sample sale a price history older than the Omnibus window", async () => {
    const [sale] = saleProducts;
    const product = await db.product.findUniqueOrThrow({ where: { slug: sale?.slug } });

    expect(await getEffectivePrice(product.id)).toMatchObject({
      gross: sale?.salePriceGross,
      isReduced: true,
      lowestPrice30dGross: sale?.priceGross,
    });
  });

  it("stores the sample redirects", async () => {
    expect(await db.redirect.count()).toBe(redirects.length);
  });

  it("stores the sample Allegro rating and related products", async () => {
    expect(await fetchAllegroRating()).toEqual(allegroRating);

    const withRelated = products.find(({ relatedSlugs }) => relatedSlugs);
    const product = await db.product.findUniqueOrThrow({
      where: { slug: withRelated?.slug },
      include: { related: true },
    });
    expect(product.related).toHaveLength(withRelated?.relatedSlugs?.length ?? 0);
  });

  it("creates no Allegro rating in production, and does on staging", async () => {
    const env = {
      ...process.env,
      NODE_ENV: "production" as const,
      ADMIN_PASSWORD: "a-long-enough-password",
    };
    for (const APP_ENV of ["", "production"]) {
      await db.storeSetting.deleteMany({ where: { key: allegroRatingKey } });
      execSync("npx prisma db seed", { stdio: "pipe", env: { ...env, APP_ENV } });
      expect(await db.storeSetting.count({ where: { key: allegroRatingKey } })).toBe(0);
      expect(await fetchAllegroRating()).toBeNull();
    }

    execSync("npx prisma db seed", { stdio: "pipe", env: { ...env, APP_ENV: "staging" } });
    expect(await fetchAllegroRating()).toEqual(allegroRating);
  });

  it("adds no second admin after the address was changed in the panel", async () => {
    const before = await db.user.count();
    execSync("npx prisma db seed", {
      stdio: "pipe",
      env: { ...process.env, ADMIN_EMAIL: "earlier-address@example.com" },
    });
    expect(await db.user.count()).toBe(before);
  });

  it("does not promote a customer who took the earlier address of the admin", async () => {
    const email = "earlier-address@example.com";
    await db.user.create({ data: { id: "seed-test-customer", email, name: "Jan Testowy" } });
    try {
      execSync("npx prisma db seed", {
        stdio: "pipe",
        env: { ...process.env, ADMIN_EMAIL: email },
      });
      const customer = await db.user.findUniqueOrThrow({
        where: { email },
        include: { accounts: true },
      });
      expect(customer).toMatchObject({ role: "CUSTOMER", accounts: [] });
    } finally {
      await db.user.deleteMany({ where: { email } });
    }
  });

  it("creates an admin who can sign in with the password from the environment", async () => {
    const email = process.env.ADMIN_EMAIL?.trim().toLowerCase() ?? "";
    const password = process.env.ADMIN_PASSWORD ?? "";

    const { user } = await auth.api.signInEmail({ body: { email, password } });
    const admin = await db.user.findUniqueOrThrow({ where: { id: user.id } });

    expect(admin.role).toBe("ADMIN");
    expect(admin.emailVerified).toBe(true);
  });
});

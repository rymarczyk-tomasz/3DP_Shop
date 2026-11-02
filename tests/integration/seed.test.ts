import { execSync } from "node:child_process";
import { afterAll, describe, expect, it } from "vitest";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { categories, products, shippingMethods } from "../../prisma/seed-data";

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
    expect(first.images).toBe(products.length);
    expect(first.priceHistory).toBe(products.length);
    expect(first.methods).toBe(shippingMethods.length);
    expect(first.codes).toBe(2);

    runSeed();

    expect(await snapshot()).toEqual(first);
  });

  it("gives each product one open starting price range", async () => {
    const ranges = await db.priceHistory.findMany({ include: { product: true } });

    for (const range of ranges) {
      expect(range.validTo).toBeNull();
      expect(range.source).toBe("BASE");
      expect(range.effectiveGross).toBe(range.product.priceGross);
      expect(range.regularGross).toBe(range.product.priceGross);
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

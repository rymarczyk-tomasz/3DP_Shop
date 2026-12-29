import "dotenv/config";
import { randomUUID } from "node:crypto";
import type { z } from "zod";
import type { Prisma } from "../src/generated/prisma/client";
import { Role } from "../src/generated/prisma/enums";
import { readAppEnv } from "../src/lib/app-env";
import { allegroRatingKey, allegroRatingSchema } from "../src/lib/catalog/settings";
import { db } from "../src/lib/db";
import {
  bankTransferDetailsKey,
  bankTransferDetailsSchema,
} from "../src/lib/payments/bank-transfer";
import { rebuildPriceTimeline } from "../src/lib/pricing/price-store";
import { readSetting } from "../src/lib/settings/store-settings";
import {
  dispatchTimeKey,
  dispatchTimeSchema,
  freeShippingThresholdKey,
  freeShippingThresholdSchema,
  shippingDispatchKey,
  shippingDispatchSchema,
  shippingSenderKey,
  shippingSenderSchema,
} from "../src/lib/shipping/settings";
import {
  allegroRating,
  bankTransferDetails,
  categories,
  discountCodes,
  dispatchTime,
  freeShippingThresholdGross,
  productStatus,
  products,
  redirects,
  shippingDispatch,
  shippingMethods,
  shippingSender,
} from "./seed-data";
import { hashPassword, needsRehash, verifyPassword } from "../src/lib/auth/password-hash";
import { grantAdminRole } from "../src/lib/auth/roles";
import { seedGuideDrafts } from "./seed-guide";
import { readAdminCredentials } from "./seed-guards";

// Older than the 30-day Omnibus window, so the sample sale has a price to compare with.
const priceHistoryDays = 60;

async function seedAdmin(email: string, password: string) {
  // The admin may have changed the address in the panel. ADMIN_EMAIL then names nobody, or a
  // customer who took the address since, and neither may become a second admin.
  const known = await db.user.findUnique({ where: { email }, select: { role: true } });
  if (known?.role !== Role.ADMIN && (await db.user.count({ where: { role: Role.ADMIN } })) > 0) {
    console.warn("ADMIN_EMAIL is not an admin, but the shop has one: nobody was promoted");
    return;
  }

  const user = await db.user.upsert({
    where: { email },
    update: {},
    create: {
      id: randomUUID(),
      email,
      name: "Administrator",
      emailVerified: true,
      role: Role.ADMIN,
    },
  });

  // Also for an existing account: removes social logins, which an admin may not use.
  await grantAdminRole(user.id);

  // An existing password stays, so a repeated seed never resets the admin's login.
  const credentialAccount = await db.account.findFirst({
    where: { userId: user.id, providerId: "credential" },
  });
  // A pre-8a scrypt hash becomes argon2id now, when the seed password still matches it.
  if (
    credentialAccount?.password &&
    needsRehash(credentialAccount.password) &&
    (await verifyPassword({ hash: credentialAccount.password, password }))
  ) {
    await db.account.update({
      where: { id: credentialAccount.id },
      data: { password: await hashPassword(password) },
    });
  }
  if (!credentialAccount) {
    await db.account.create({
      data: {
        id: randomUUID(),
        userId: user.id,
        accountId: user.id,
        providerId: "credential",
        password: await hashPassword(password),
      },
    });
  }
}

async function seedCategories() {
  const categoryIds = new Map<string, string>();

  for (const [index, { faqs, ...category }] of categories.entries()) {
    const data = { ...category, sortOrder: index, showInNav: true, showOnHome: true };
    const { id } = await db.category.upsert({
      where: { slug: category.slug },
      update: data,
      create: data,
    });
    categoryIds.set(category.slug, id);

    await db.faqItem.deleteMany({ where: { categoryId: id } });
    await db.faqItem.createMany({
      data: faqs.map((faq, sortOrder) => ({ ...faq, categoryId: id, sortOrder })),
    });
  }

  return categoryIds;
}

async function seedProducts(categoryIds: Map<string, string>) {
  const historyStart = new Date(Date.now() - priceHistoryDays * 24 * 60 * 60 * 1000);

  const relatedByProduct = new Map<string, string[]>();

  for (const { categorySlug, salePriceGross, relatedSlugs = [], ...product } of products) {
    const categoryId = categoryIds.get(categorySlug);
    if (!categoryId) {
      throw new Error(`Unknown category: ${categorySlug}`);
    }

    const data = { ...product, categoryId, status: productStatus };
    const { id } = await db.product.upsert({
      where: { slug: product.slug },
      update: data,
      create: data,
    });

    // In the shop from the first seed, so later price changes keep their history.
    await db.product.updateMany({
      where: { id, publishedAt: null },
      data: { publishedAt: historyStart },
    });

    // Sample products have no photos, and the shop shows its token-based placeholder instead.
    await db.productImage.deleteMany({ where: { productId: id } });

    const hasPriceHistory = await db.priceHistory.count({ where: { productId: id } });
    if (hasPriceHistory === 0) {
      await rebuildPriceTimeline(id, historyStart);
    }

    if (salePriceGross !== undefined) {
      await db.product.update({ where: { id }, data: { salePriceGross } });
      await rebuildPriceTimeline(id);
    }

    relatedByProduct.set(id, relatedSlugs);
  }

  // A second pass, because a related product may come later in the list.
  for (const [id, relatedSlugs] of relatedByProduct) {
    await db.product.update({
      where: { id },
      data: { related: { set: relatedSlugs.map((slug) => ({ slug })) } },
    });
  }
}

async function seedShippingMethods() {
  for (const method of shippingMethods) {
    await db.shippingMethod.upsert({
      where: { carrier: method.carrier },
      // Prices saved in the panel stay.
      update: {},
      create: method,
    });
  }
}

async function seedDiscountCodes() {
  for (const code of discountCodes) {
    await db.discountCode.upsert({ where: { code: code.code }, update: code, create: code });
  }
}

async function seedRedirects() {
  for (const redirect of redirects) {
    await db.redirect.upsert({
      where: { fromPath: redirect.fromPath },
      update: redirect,
      create: redirect,
    });
  }
}

// What was saved in the panel stays. Only a missing value, or one the shop cannot read, is filled.
async function seedSetting(key: string, schema: z.ZodType, value: Prisma.InputJsonValue) {
  if ((await readSetting(key, schema)) !== null) return;
  await db.storeSetting.upsert({ where: { key }, update: { value }, create: { key, value } });
}

async function seedStoreSettings() {
  await seedSetting(allegroRatingKey, allegroRatingSchema, allegroRating);
  await seedSetting(
    freeShippingThresholdKey,
    freeShippingThresholdSchema,
    freeShippingThresholdGross,
  );
  await seedSetting(dispatchTimeKey, dispatchTimeSchema, dispatchTime);
  await seedSetting(bankTransferDetailsKey, bankTransferDetailsSchema, bankTransferDetails);
  await seedSetting(shippingSenderKey, shippingSenderSchema, shippingSender);
  await seedSetting(shippingDispatchKey, shippingDispatchSchema, shippingDispatch);
}

async function main() {
  const { email, password } = readAdminCredentials(process.env);
  await seedAdmin(email, password);
  await seedGuideDrafts();

  // Staging is a production build with fictional data.
  if (process.env.NODE_ENV === "production" && readAppEnv() !== "staging") {
    console.log(
      "Seeded the admin account and the guide drafts. Sample data is skipped in production.",
    );
    return;
  }

  const categoryIds = await seedCategories();
  await seedProducts(categoryIds);
  await seedShippingMethods();
  await seedDiscountCodes();
  await seedRedirects();
  await seedStoreSettings();
  console.log("Seeded the admin account, the guide drafts and sample data.");
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());

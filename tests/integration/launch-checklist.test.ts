import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const connected = vi.hoisted(() => ({ ids: [] as string[] }));

// What .env says about the operators is tested in tests/unit/integration-status.test.ts.
vi.mock("@/lib/integrations/status", () => ({
  listIntegrations: async () =>
    ["p24", "furgonetka", "fakturownia"].map((id) => ({
      id,
      state: "ready",
      mode: null,
      missing: [],
      mocked: !connected.ids.includes(id),
    })),
}));

import { Prisma } from "@/generated/prisma/client";
import { LegalDocumentKind, ProductStatus, ShippingCarrier } from "@/generated/prisma/enums";
import { getLaunchChecklist } from "@/lib/admin/launch-checklist";
import { allegroRatingKey } from "@/lib/catalog/settings";
import { db } from "@/lib/db";
import { bankTransferDetailsKey } from "@/lib/payments/bank-transfer";
import { paymentSwitchesKey } from "@/lib/payments/payment-methods";
import {
  companyDetailsKey,
  contactDetailsKey,
  notificationEmailsKey,
  producerDetailsKey,
} from "@/lib/settings/shop-details";
import { shippingDispatchKey, shippingSenderKey } from "@/lib/shipping/settings";
import {
  allegroRating,
  bankTransferDetails,
  products as sampleProducts,
  shippingDispatch,
  shippingSender,
} from "../../prisma/seed-data";
import { richText } from "../helpers/settings-form";

// Stage 14d: the list looks at the whole shop, so the settings, the codes, the methods and the
// visible products of the test database step aside and come back at the end.

const prefix = "launch-test";
const address = { street: "Fikcyjna 7", postalCode: "00-001", city: "Warszawa" };
const company = { name: "Firma Testowa", nip: "1234563218", regon: null, ...address };
let restore: () => Promise<void>;
let categoryId = "";

const set = (key: string, value: Prisma.InputJsonValue) =>
  db.storeSetting.upsert({ where: { key }, update: { value }, create: { key, value } });

async function removeFixtures() {
  await db.product.deleteMany({ where: { category: { slug: prefix } } });
  await db.faqItem.deleteMany({ where: { category: { slug: prefix } } });
  await db.category.deleteMany({ where: { slug: prefix } });
  await db.legalDocumentVersion.deleteMany();
}

beforeAll(async () => {
  await removeFixtures();
  const settings = await db.storeSetting.findMany();
  const methods = await db.shippingMethod.findMany();
  const visible = await db.product.findMany({
    where: { status: ProductStatus.ACTIVE },
    select: { id: true },
  });
  const codes = await db.discountCode.findMany({ where: { active: true }, select: { id: true } });
  const answers = await db.faqItem.findMany({
    where: { answer: { startsWith: "Przykładowa odpowiedź" } },
  });
  const ids = (rows: { id: string }[]) => ({ id: { in: rows.map(({ id }) => id) } });

  await db.product.updateMany({ where: ids(visible), data: { status: ProductStatus.HIDDEN } });
  await db.discountCode.updateMany({ where: ids(codes), data: { active: false } });
  await db.faqItem.updateMany({ where: ids(answers), data: { answer: "Prawdziwa odpowiedź." } });
  await db.shippingMethod.deleteMany();
  categoryId = (await db.category.create({ data: { slug: prefix, name: "Start" } })).id;

  restore = async () => {
    await removeFixtures();
    await db.storeSetting.deleteMany();
    await db.storeSetting.createMany({
      data: settings.map(({ key, value }) => ({ key, value: value as object })),
    });
    await db.shippingMethod.deleteMany();
    await db.shippingMethod.createMany({ data: methods });
    await db.product.updateMany({ where: ids(visible), data: { status: ProductStatus.ACTIVE } });
    await db.discountCode.updateMany({ where: ids(codes), data: { active: true } });
    for (const { id, answer } of answers) {
      await db.faqItem.update({ where: { id }, data: { answer } });
    }
  };
});
afterAll(() => restore());

beforeEach(async () => {
  await db.storeSetting.deleteMany();
  connected.ids = [];
  vi.stubEnv("ADMIN_NOTIFY_EMAIL", "");
});

const addProduct = (sku: string, data: Partial<Prisma.ProductUncheckedCreateInput> = {}) =>
  db.product.create({
    data: {
      slug: `${prefix}-${sku.toLowerCase()}`,
      sku,
      name: `Produkt ${sku}`,
      description: "Opis właściciela.",
      priceGross: 5000,
      status: ProductStatus.ACTIVE,
      categoryId,
      ...data,
    },
  });

const openIds = async () => (await getLaunchChecklist())?.open.map(({ id }) => id) ?? [];

describe("the list of what to do before the opening", () => {
  it("names everything in an empty shop and nothing in a finished one", async () => {
    expect(await openIds()).toEqual([
      "company",
      "contact",
      "producer",
      "notifications",
      "terms",
      "privacy",
      "returns",
      "deliveryPage",
      "cookies",
      "bankAccount",
      "payments",
      "delivery",
      "furgonetka",
      "sender",
      "products",
      "invoices",
    ]);

    await set(companyDetailsKey, company);
    await set(contactDetailsKey, { email: "kontakt@example.com", phone: null });
    await set(producerDetailsKey, {
      name: "Producent",
      ...address,
      email: "producent@example.com",
    });
    await set(notificationEmailsKey, ["biuro@example.com"]);
    await set(bankTransferDetailsKey, {
      recipient: "Firma Testowa",
      accountNumber: "83 1010 1023 0000 2613 9510 0000",
    });
    await set(shippingSenderKey, { ...shippingSender, company: "Firma Testowa" });
    await set(shippingDispatchKey, shippingDispatch);
    await db.legalDocumentVersion.createMany({
      data: Object.values(LegalDocumentKind).map((kind) => ({
        kind,
        version: "2026-12-29",
        content: richText("Treść."),
        publishedBy: "x",
      })),
    });
    await db.shippingMethod.create({
      data: { carrier: ShippingCarrier.DPD, name: "DPD", priceGross: 1999 },
    });
    await addProduct("LAUNCH-1", {
      safetyInfo: "Montuj na wkręty.",
      images: { create: { url: "/media/products/x.webp", alt: "Opis" } },
    });
    connected.ids = ["p24", "furgonetka"];
    // The invoices are still not connected, which is optional.
    await expect(getLaunchChecklist()).resolves.toBeNull();
  });

  it("points at the products without photos and safety texts, and at the sample data", async () => {
    const bare = await addProduct("LAUNCH-2");
    const [sample] = sampleProducts;
    const seeded = await db.product.findUnique({ where: { sku: sample!.sku } });
    if (seeded)
      await db.product.update({ where: { id: seeded.id }, data: { sku: "LAUNCH-ASIDE" } });
    try {
      const example = await addProduct(sample!.sku, { description: sample!.description });
      await db.faqItem.create({
        data: {
          categoryId,
          question: "Pytanie?",
          answer: "Przykładowa odpowiedź do uzupełnienia przez właściciela.",
        },
      });
      await set(allegroRatingKey, allegroRating);
      await set(bankTransferDetailsKey, bankTransferDetails);
      await set(shippingSenderKey, shippingSender);
      await set(shippingDispatchKey, shippingDispatch);

      const open = (await getLaunchChecklist())?.open ?? [];
      const productsOf = (id: string) => open.find((item) => item.id === id)?.products;
      expect(productsOf("photos")).toEqual({
        total: 1,
        rows: [{ id: bare.id, name: "Produkt LAUNCH-2" }],
      });
      expect(productsOf("safety")).toEqual(productsOf("photos"));
      expect(productsOf("sampleProducts")).toEqual({
        total: 1,
        rows: [{ id: example.id, name: example.name }],
      });
      expect(open.map(({ id }) => id)).toEqual(
        expect.arrayContaining(["sampleRating", "sampleAnswers", "bankAccount", "sender"]),
      );
      await db.product.delete({ where: { id: example.id } });
    } finally {
      if (seeded) {
        await db.product.update({ where: { id: seeded.id }, data: { sku: seeded.sku } });
      }
    }
  });

  it("asks for no operator in a shop that takes transfers alone, and for no account without them", async () => {
    await set(paymentSwitchesKey, { BLIK: false, ONLINE: false, BANK_TRANSFER: true });
    const transfersOnly = await openIds();
    expect(transfersOnly).not.toContain("payments");
    expect(transfersOnly).toContain("bankAccount");

    // Nothing to pay with is not a shop that is ready.
    await set(paymentSwitchesKey, { BLIK: false, ONLINE: false, BANK_TRANSFER: false });
    vi.stubEnv("ADMIN_NOTIFY_EMAIL", "biuro@example.com");
    const open = await openIds();
    expect(open).toContain("payments");
    expect(open).not.toContain("bankAccount");
    expect(open).not.toContain("notifications");
  });
});

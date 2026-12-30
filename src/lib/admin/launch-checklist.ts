import { adminPaths } from "@/content/pl/admin";
import { LegalDocumentKind, ProductStatus } from "@/generated/prisma/enums";
import { productEditPath } from "@/lib/admin/product-paths";
import {
  isSampleAccount,
  isSampleProduct,
  isSampleRating,
  isSampleSender,
  sampleAnswers,
  sampleCodes,
} from "@/lib/admin/sample-data";
import { allegroRatingKey, allegroRatingSchema } from "@/lib/catalog/settings";
import { db } from "@/lib/db";
import { listIntegrations } from "@/lib/integrations/status";
import { legalSlug } from "@/lib/legal/documents";
import { getBankTransferDetails } from "@/lib/payments/bank-transfer-store";
import { getPaymentSwitches } from "@/lib/payments/payment-methods-store";
import { fetchShopDetails } from "@/lib/settings/shop-details-store";
import { notificationEmailsKey, notificationEmailsSchema } from "@/lib/settings/shop-details";
import { readSetting } from "@/lib/settings/store-settings";
import { readClosedKey } from "@/lib/shop-closed";
import {
  shippingDispatchKey,
  shippingDispatchSchema,
  shippingSenderKey,
  shippingSenderSchema,
} from "@/lib/shipping/settings";
import type { IntegrationStatus } from "@/lib/types/admin-shipping";
import {
  launchItemIds,
  type LaunchChecklist,
  type LaunchItem,
  type LaunchItemId,
  type LaunchProduct,
} from "@/lib/types/launch-checklist";

// What the owner still has to do before customers come. It only reminds: nothing in the shop waits
// for it. Every item is worked out from the settings, the products and the integrations of now.

const shownProducts = 5;

const optionalItems: readonly LaunchItemId[] = ["sampleCodes", "invoices"];

const legalPath = (kind: LegalDocumentKind) => `${adminPaths.legalDocuments}/${legalSlug(kind)}`;

const paths: Record<LaunchItemId, string> = {
  company: adminPaths.settings,
  contact: adminPaths.settings,
  producer: adminPaths.settings,
  notifications: adminPaths.settings,
  terms: legalPath(LegalDocumentKind.TERMS),
  privacy: legalPath(LegalDocumentKind.PRIVACY),
  returns: legalPath(LegalDocumentKind.RETURNS),
  deliveryPage: legalPath(LegalDocumentKind.DELIVERY),
  cookies: legalPath(LegalDocumentKind.COOKIES),
  bankAccount: adminPaths.bankAccount,
  payments: adminPaths.shipping,
  delivery: adminPaths.shipping,
  furgonetka: adminPaths.shipping,
  sender: adminPaths.sender,
  products: adminPaths.newProduct,
  sampleProducts: adminPaths.products,
  photos: adminPaths.products,
  safety: adminPaths.products,
  sampleRating: adminPaths.settings,
  sampleAnswers: adminPaths.categories,
  sampleCodes: adminPaths.promotions,
  invoices: adminPaths.shipping,
  // The shop as customers will see it: the panel has let this browser in (src/proxy.ts).
  opening: "/",
};

// What is left of the items. True: done. A list: the products that still need it.
export type LaunchState = Record<LaunchItemId, boolean | LaunchProduct[]>;

export function toLaunchChecklist(state: LaunchState): LaunchChecklist {
  const isOpen = (id: LaunchItemId) => {
    const value = state[id];
    return Array.isArray(value) ? value.length > 0 : !value;
  };
  const isOptional = (id: LaunchItemId) => optionalItems.includes(id);
  const required = launchItemIds.filter((id) => !isOptional(id));
  const missing = required.filter(isOpen);
  if (missing.length === 0) return null;
  return {
    done: required.length - missing.length,
    total: required.length,
    open: [...missing, ...optionalItems.filter(isOpen)].map((id): LaunchItem => {
      const left = state[id];
      const products = Array.isArray(left) ? left : null;
      const [only] = products ?? [];
      return {
        id,
        optional: isOptional(id),
        // Straight to the product when there is just one.
        href: only && products?.length === 1 ? productEditPath(only.id) : paths[id],
        ...(products && {
          products: { total: products.length, rows: products.slice(0, shownProducts) },
        }),
      };
    }),
  };
}

// An operator that pretends, as in development, is not connected.
const isConnected = (integrations: readonly IntegrationStatus[], id: IntegrationStatus["id"]) =>
  integrations.some(
    (integration) => integration.id === id && integration.state === "ready" && !integration.mocked,
  );

async function readLaunchState(): Promise<LaunchState> {
  const [
    { company, contact, producer },
    notificationEmails,
    published,
    account,
    switches,
    integrations,
    activeMethods,
    sender,
    dispatch,
    visible,
    rating,
    exampleAnswers,
    exampleCodes,
  ] = await Promise.all([
    fetchShopDetails(),
    readSetting(notificationEmailsKey, notificationEmailsSchema),
    db.legalDocumentVersion.findMany({ distinct: ["kind"], select: { kind: true } }),
    getBankTransferDetails(),
    getPaymentSwitches(),
    listIntegrations(),
    db.shippingMethod.count({ where: { active: true } }),
    readSetting(shippingSenderKey, shippingSenderSchema),
    readSetting(shippingDispatchKey, shippingDispatchSchema),
    db.product.findMany({
      where: { status: ProductStatus.ACTIVE, deletedAt: null },
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        sku: true,
        description: true,
        safetyWarnings: true,
        safetyInfo: true,
        _count: { select: { images: true } },
      },
    }),
    readSetting(allegroRatingKey, allegroRatingSchema),
    db.faqItem.count({ where: { answer: { in: sampleAnswers }, categoryId: { not: null } } }),
    db.discountCode.count({ where: { code: { in: sampleCodes }, active: true } }),
  ]);
  const isPublished = (kind: LegalDocumentKind) => published.some((text) => text.kind === kind);
  const named = (rows: typeof visible) => rows.map(({ id, name }) => ({ id, name }));
  const samples = visible.filter(isSampleProduct);
  // They go away, so nobody has to add photos and warnings to them.
  const own = visible.filter((product) => !samples.includes(product));

  return {
    company: company !== null,
    contact: contact.email !== null,
    producer: producer !== null,
    notifications: notificationEmails !== null || Boolean(process.env.ADMIN_NOTIFY_EMAIL?.trim()),
    terms: isPublished(LegalDocumentKind.TERMS),
    privacy: isPublished(LegalDocumentKind.PRIVACY),
    returns: isPublished(LegalDocumentKind.RETURNS),
    deliveryPage: isPublished(LegalDocumentKind.DELIVERY),
    cookies: isPublished(LegalDocumentKind.COOKIES),
    bankAccount: !switches.BANK_TRANSFER || (account !== null && !isSampleAccount(account)),
    // Without the operator only for a shop that takes transfers alone.
    payments:
      switches.BLIK || switches.ONLINE ? isConnected(integrations, "p24") : switches.BANK_TRANSFER,
    delivery: activeMethods > 0,
    furgonetka: isConnected(integrations, "furgonetka"),
    sender: sender !== null && dispatch !== null && !isSampleSender(sender),
    products: own.length > 0,
    sampleProducts: named(samples),
    photos: named(own.filter(({ _count }) => _count.images === 0)),
    safety: named(own.filter((product) => !product.safetyWarnings && !product.safetyInfo)),
    sampleRating: rating === null || !isSampleRating(rating),
    sampleAnswers: exampleAnswers === 0,
    sampleCodes: exampleCodes === 0,
    invoices: isConnected(integrations, "fakturownia"),
    opening: readClosedKey() === null,
  };
}

export const getLaunchChecklist = async (): Promise<LaunchChecklist> =>
  toLaunchChecklist(await readLaunchState());

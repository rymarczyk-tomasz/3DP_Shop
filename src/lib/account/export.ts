import type { Prisma } from "@/generated/prisma/client";
import {
  consentsOf,
  recordsOfAccount,
  recordsOfGuest,
  type CustomerRecords,
} from "@/lib/account/customer-records";
import { db } from "@/lib/db";
import { finalInvoiceWhere } from "@/lib/invoices/state";

const orderSelect = {
  number: true,
  createdAt: true,
  status: true,
  email: true,
  phone: true,
  customerName: true,
  shippingName: true,
  shippingAddress: true,
  pickupPoint: true,
  wantsInvoice: true,
  invoiceData: true,
  itemsGross: true,
  discountGross: true,
  discountCode: true,
  promotionDiscounts: true,
  shippingGross: true,
  totalGross: true,
  paymentMethod: true,
  paidAt: true,
  items: {
    select: { name: true, sku: true, quantity: true, unitGross: true, lineTotalGross: true },
  },
  returns: {
    select: {
      number: true,
      type: true,
      status: true,
      items: true,
      reason: true,
      decidedAt: true,
      decisionMessage: true,
      createdAt: true,
    },
  },
  // The PDF is behind the button at the order; here is what identifies the document.
  invoices: {
    where: finalInvoiceWhere,
    orderBy: { sequence: "asc" },
    select: { kind: true, number: true, issuedAt: true, ksefNumber: true },
  },
  shipment: { select: { carrier: true, trackingNumber: true, status: true } },
  reviews: {
    orderBy: { createdAt: "asc" },
    select: {
      product: { select: { name: true } },
      authorName: true,
      rating: true,
      body: true,
      status: true,
      rejectionReason: true,
      createdAt: true,
      publishedAt: true,
    },
  },
} satisfies Prisma.OrderSelect;

async function exportRecords(records: CustomerRecords, now: Date) {
  const [orders, consents, inquiries, newsletterAsGuest] = await Promise.all([
    db.order.findMany({
      where: records.orders,
      orderBy: { createdAt: "asc" },
      select: orderSelect,
    }),
    db.consent.findMany({
      where: await consentsOf(db, records),
      orderBy: { createdAt: "asc" },
      select: { type: true, granted: true, documentVersion: true, source: true, createdAt: true },
    }),
    db.customRequest.findMany({
      where: records.inquiries,
      orderBy: { createdAt: "asc" },
      select: {
        number: true,
        createdAt: true,
        status: true,
        email: true,
        phone: true,
        equipment: true,
        description: true,
        // The files themselves are too large for one document; the shop sends them on request.
        photos: {
          orderBy: { sortOrder: "asc" },
          select: { width: true, height: true, bytes: true },
        },
      },
    }),
    db.newsletterSubscriber.findMany({
      where: records.newsletter,
      select: { email: true, requestedAt: true, confirmedAt: true },
    }),
  ]);
  return {
    exportedAt: now.toISOString(),
    // Amounts are in grosze (1/100 PLN).
    moneyUnit: "PLN grosze",
    orders,
    consents,
    inquiries,
    newsletterAsGuest,
  };
}

// The customer's data as one JSON document (docs/SECURITY.md, section 1: RODO access and
// portability). Never included: password hashes, OAuth tokens, 2FA secrets, session tokens,
// e-mail HMACs, order access tokens and admin notes.
export async function buildAccountExport(userId: string, now = new Date()) {
  const user = await db.user.findUniqueOrThrow({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      email: true,
      emailVerified: true,
      phone: true,
      marketingConsent: true,
      createdAt: true,
      accounts: { select: { providerId: true, createdAt: true } },
      sessions: { select: { userAgent: true, createdAt: true, updatedAt: true, expiresAt: true } },
      addresses: {
        select: {
          label: true,
          name: true,
          phone: true,
          street: true,
          postalCode: true,
          city: true,
          country: true,
          isDefault: true,
          createdAt: true,
        },
      },
      pickupPoints: { select: { carrier: true, pointId: true, point: true, isDefault: true } },
      companyProfiles: {
        select: {
          nip: true,
          companyName: true,
          street: true,
          postalCode: true,
          city: true,
          isDefault: true,
        },
      },
    },
  });
  const { id, accounts, sessions, ...profile } = user;
  const records = recordsOfAccount({ id, ...profile });
  return { ...(await exportRecords(records, now)), profile, signInMethods: accounts, sessions };
}

// The same for a customer without an account: the contact data is in the orders.
export function buildGuestExport(pseudonym: string, now = new Date()) {
  return exportRecords(recordsOfGuest(pseudonym), now);
}

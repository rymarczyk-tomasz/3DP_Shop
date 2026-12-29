import { db } from "@/lib/db";

// The customer's data as one JSON document (docs/SECURITY.md, section 1: RODO access and
// portability). Never included: password hashes, OAuth tokens, 2FA secrets, session tokens,
// e-mail HMACs, order access tokens and admin notes.
export async function buildAccountExport(userId: string, now = new Date()) {
  const user = await db.user.findUniqueOrThrow({
    where: { id: userId },
    select: {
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
  const [orders, consents] = await Promise.all([
    db.order.findMany({
      where: { userId },
      orderBy: { createdAt: "asc" },
      select: {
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
        shipment: { select: { carrier: true, trackingNumber: true, status: true } },
      },
    }),
    db.consent.findMany({
      where: { userId },
      orderBy: { createdAt: "asc" },
      select: { type: true, granted: true, documentVersion: true, source: true, createdAt: true },
    }),
  ]);

  const { accounts, sessions, ...profile } = user;
  return {
    exportedAt: now.toISOString(),
    // Amounts are in grosze (1/100 PLN).
    moneyUnit: "PLN grosze",
    profile,
    signInMethods: accounts,
    sessions,
    orders,
    consents,
  };
}

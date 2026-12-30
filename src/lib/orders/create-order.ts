import type { Prisma } from "@/generated/prisma/client";
import { ConsentType, OrderStatus, PaymentMethod, ShippingCarrier } from "@/generated/prisma/enums";
import {
  saveAddressIfNew,
  saveCompanyFromCheckout,
  savePickupPointIfNew,
} from "@/lib/account/saved-data";
import { loadCartView } from "@/lib/cart/cart-view";
import { countPieces } from "@/lib/cart/pieces";
import { emailHmac as hashEmail, normalizeEmail } from "@/lib/crypto";
import { db } from "@/lib/db";
import { storedBuyerOf } from "@/lib/invoices/buyer";
import { currentLegalVersions } from "@/lib/legal/store";
import { requestGuestNewsletter, setAccountNewsletter } from "@/lib/newsletter/subscription";
import { queueNewOrderEmail } from "@/lib/notifications/orders";
import { createOrderAccessToken } from "@/lib/orders/access-token";
import { lockPromotionsForPricing } from "@/lib/pricing/price-store";
import { getUsablePaymentMethods } from "@/lib/payments/payment-methods-store";
import { recordReviewConsent } from "@/lib/reviews/request-consent";
import { fetchReviewSettings } from "@/lib/settings/reviews";
import { lockSettingsForReading } from "@/lib/settings/store-settings";
import { checkPickupPoint, loadCheckoutShipping } from "@/lib/shipping/checkout-shipping";
import { configuredShippingProviderId } from "@/lib/shipping/registry";
import type { PickupPoint } from "@/lib/shipping/types";
import type { DiscountRejection } from "@/lib/types/cart";
import type { CheckoutDiscountRejection, CheckoutError } from "@/lib/types/checkout";
import type { CheckoutData } from "@/lib/validation/checkout";

const minute = 60 * 1000;

// docs/ARCHITECTURE.md, section 4: three days for a bank transfer, 30 minutes online.
export const paymentWindowMs: Record<CheckoutData["payment"]["method"], number> = {
  [PaymentMethod.BANK_TRANSFER]: 3 * 24 * 60 * minute,
  [PaymentMethod.ONLINE]: 30 * minute,
  [PaymentMethod.BLIK]: 30 * minute,
};

export const checkoutConsentSource = "checkout";

export type CreateOrderInput = {
  data: CheckoutData;
  cartId: string;
  // From the session, never from the form.
  userId: string | null;
  now?: Date;
};

export type CreatedOrder = {
  id: string;
  number: number;
  totalGross: number;
  paymentMethod: PaymentMethod;
  // Shown once: the database keeps only its hash and an encrypted copy.
  accessToken: string;
};

export type CreateOrderResult = { ok: true; order: CreatedOrder } | CheckoutError;

// Ends the transaction without writing anything and carries the reason to the caller.
class CheckoutRejection extends Error {
  constructor(readonly result: CheckoutError) {
    super(result.error);
    this.name = "CheckoutRejection";
  }
}

function reject(
  error: CheckoutError["error"],
  discountReason?: DiscountRejection | CheckoutDiscountRejection,
): never {
  throw new CheckoutRejection({ ok: false, error, ...(discountReason ? { discountReason } : {}) });
}

// One code per order. Limits are checked by e-mail as well as by account, so a guest cannot
// reuse a first-order code with a new account or the other way round.
async function redeemDiscountCode(
  tx: Prisma.TransactionClient,
  code: string,
  customer: { emailHmac: string; userId: string | null },
): Promise<string> {
  // Serialises checkouts by the same customer, so two parallel orders cannot both pass the
  // per-customer checks below.
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${customer.emailHmac}, 0))`;

  const record = await tx.discountCode.findUnique({
    where: { code },
    select: { id: true, firstOrderOnly: true, maxUsesPerCustomer: true },
  });
  if (!record) {
    reject("discount_rejected", "unknown");
  }

  const sameCustomer: Prisma.OrderWhereInput[] = [{ emailHmac: customer.emailHmac }];
  if (customer.userId) {
    sameCustomer.push({ userId: customer.userId });
  }

  if (record.firstOrderOnly) {
    // Cancelled orders do not count: the customer never received anything.
    const previous = await tx.order.count({
      where: { OR: sameCustomer, status: { not: OrderStatus.CANCELLED } },
    });
    if (previous > 0) {
      reject("discount_rejected", "first_order_only");
    }
  }

  if (record.maxUsesPerCustomer !== null) {
    const used = await tx.discountRedemption.count({
      where: {
        discountCodeId: record.id,
        releasedAt: null,
        OR: [
          { emailHmac: customer.emailHmac },
          ...(customer.userId ? [{ userId: customer.userId }] : []),
        ],
      },
    });
    if (used >= record.maxUsesPerCustomer) {
      reject("discount_rejected", "customer_limit");
    }
  }

  // The global limit as one conditional update, so parallel orders cannot exceed it.
  const { count } = await tx.discountCode.updateMany({
    where: {
      id: record.id,
      OR: [{ maxUses: null }, { usedCount: { lt: tx.discountCode.fields.maxUses } }],
    },
    data: { usedCount: { increment: 1 } },
  });
  if (count === 0) {
    reject("discount_rejected", "used_up");
  }
  return record.id;
}

// Checks done before the transaction, because they call the shipping provider. Nothing is written
// yet, so a refusal leaves the cart as it was.
async function checkShippingProvider(data: CheckoutData): Promise<PickupPoint | null> {
  const { methods } = await loadCheckoutShipping();
  const method = methods.find((candidate) => candidate.carrier === data.shipping.carrier);
  if (!method) {
    reject("shipping_unavailable");
  }
  if (!method.available) {
    reject("pickup_points_unavailable");
  }

  if (data.shipping.carrier !== ShippingCarrier.INPOST_LOCKER) {
    return null;
  }
  const check = await checkPickupPoint(data.shipping.carrier, data.shipping.pickupPointId);
  if (check.kind === "unchecked") {
    reject("pickup_points_unavailable");
  }
  if (check.kind === "unknown") {
    reject("pickup_point_not_found");
  }
  return check.point;
}

// What a signed-in customer asked to keep (stage 8b), in the order's transaction. A full list or
// a known entry is skipped without failing the order.
async function saveToAccount(
  tx: Prisma.TransactionClient,
  userId: string,
  data: CheckoutData,
  pickupPoint: PickupPoint | null,
) {
  const { shipping, invoice, contact, save } = data;
  if (save.address && "address" in shipping) {
    await saveAddressIfNew(tx, userId, {
      label: null,
      name: contact.name,
      phone: contact.phone,
      address: shipping.address,
      isDefault: false,
    });
  }
  if (save.pickupPoint && pickupPoint) {
    await savePickupPointIfNew(tx, userId, {
      carrier: shipping.carrier,
      provider: configuredShippingProviderId(),
      point: pickupPoint,
    });
  }
  if (save.company && invoice.wantsInvoice) {
    await saveCompanyFromCheckout(tx, userId, {
      nip: invoice.nip,
      companyName: invoice.companyName,
      address: invoice.address,
      isDefault: false,
    });
  }
}

// docs/ARCHITECTURE.md, section 4, "Złożenie zamówienia". Prices, discounts and shipping are
// recalculated here; nothing the browser sent about money is used.
export async function createOrder({
  data,
  cartId,
  userId,
  now: fixedNow,
}: CreateOrderInput): Promise<CreateOrderResult> {
  try {
    const pickupPoint = await checkShippingProvider(data);
    const email = normalizeEmail(data.contact.email);
    const emailHmac = hashEmail(email);
    const access = createOrderAccessToken(fixedNow ?? new Date());

    const order = await db.$transaction(async (tx) => {
      // Prices of delivery, the free shipping threshold and the methods that are switched on all
      // come from one state of the settings.
      await lockSettingsForReading(tx);
      // The customer accepts the texts that were on the page, never ones published since.
      const legal = await currentLegalVersions(tx);
      const seen = data.shown?.legal;
      if (seen && (seen.terms !== legal.terms || seen.privacy !== legal.privacy)) {
        reject("terms_changed");
      }
      // Nobody changes or deletes a promotion between the prices read here and the saved order.
      await lockPromotionsForPricing(tx);
      // A double click must not turn one cart into two orders.
      const [cart] = await tx.$queryRaw<{ discountCode: string | null }[]>`
        SELECT "discountCode" FROM "Cart" WHERE "id" = ${cartId} FOR UPDATE`;
      // The code is read, checked and counted under one lock, so an order never uses a code that
      // the admin has just switched off or changed.
      const lockedCodes = cart?.discountCode
        ? await tx.$queryRaw<unknown[]>`
            SELECT 1 FROM "DiscountCode" WHERE "code" = ${cart.discountCode} FOR UPDATE`
        : [];

      // Nor is a product saved between its price, its category and the order. By id, so two orders
      // never wait for each other.
      await tx.$queryRaw`
        SELECT 1 FROM "Product"
        WHERE "id" IN (SELECT "productId" FROM "CartItem" WHERE "cartId" = ${cartId})
        ORDER BY "id" FOR SHARE`;
      // Read only now: what changed while this was waiting for the locks already counts.
      const now = fixedNow ?? new Date();
      const { totals } = await loadCartView(cartId, { now, client: tx });
      if (totals.lines.length === 0) {
        reject("empty_cart");
      }
      if (totals.checkoutBlockers.includes("sales_paused")) {
        reject("sales_paused");
      }
      if (totals.checkoutBlockers.includes("over_limit")) {
        reject("quantity_limit");
      }

      const { discount } = totals;
      if (discount?.status === "rejected") {
        reject("discount_rejected", discount.reason);
      }
      // A code added under this name only after the lock found none.
      if (discount && lockedCodes.length === 0) {
        reject("discount_rejected", "unknown");
      }
      const discountCodeId =
        discount?.status === "applied"
          ? await redeemDiscountCode(tx, discount.code, { emailHmac, userId })
          : null;

      const shippingMethod = await tx.shippingMethod.findUnique({
        where: { carrier: data.shipping.carrier },
      });
      if (!shippingMethod?.active) {
        reject("shipping_unavailable");
      }
      if (!(await getUsablePaymentMethods(tx)).includes(data.payment.method)) {
        reject("payment_unavailable");
      }
      const freeShipping = totals.freeShippingByCode || totals.freeShipping?.qualifies === true;
      const shippingGross = freeShipping ? 0 : shippingMethod.priceGross;

      // A price changed, or a product left the shop, while the checkout was open. The customer
      // agrees to an amount and a basket, so nothing is ordered for another one.
      const totalGross = totals.totalGross + shippingGross;
      const { shown } = data;
      if (shown && (shown.totalGross !== totalGross || shown.pieces !== countPieces(totals))) {
        reject("total_changed");
      }

      const products = await tx.product.findMany({
        where: { id: { in: totals.lines.map((line) => line.productId) } },
        select: { id: true, sku: true },
      });
      const skus = new Map(products.map((product) => [product.id, product.sku]));

      const { invoice, shipping } = data;
      // The box counts only while the shop offers it.
      const wantsReviewEmail =
        data.consents.reviewRequest && (await fetchReviewSettings(tx)).collectConsent;
      const created = await tx.order.create({
        data: {
          accessTokenHash: access.tokenHash,
          accessTokenEncrypted: access.tokenEncrypted,
          accessTokenExpiresAt: access.expiresAt,
          userId,
          email,
          emailHmac,
          phone: data.contact.phone,
          customerName: data.contact.name,
          shippingCarrier: shipping.carrier,
          shippingName: shippingMethod.name,
          shippingAddress:
            "address" in shipping ? { ...shipping.address, country: "PL" } : undefined,
          pickupPointId: pickupPoint?.id,
          pickupPoint: pickupPoint ?? undefined,
          shippingGross,
          shippingVatRate: shippingMethod.vatRate,
          wantsInvoice: invoice.wantsInvoice,
          invoiceData: invoice.wantsInvoice ? storedBuyerOf(invoice) : undefined,
          itemsGross: totals.itemsGross,
          discountGross: totals.discountGross,
          totalGross,
          discountCode: discount?.status === "applied" ? discount.code : null,
          promotionDiscounts: totals.promotions.length > 0 ? totals.promotions : undefined,
          estimatedDispatchDays: totals.dispatchDays ?? 0,
          paymentMethod: data.payment.method,
          termsVersion: legal.terms,
          privacyVersion: legal.privacy,
          reviewEmailAgreedAt: wantsReviewEmail ? now : null,
          paymentDeadlineAt: new Date(now.getTime() + paymentWindowMs[data.payment.method]),
          // The same clock as the deadline, so the payment window is exact.
          createdAt: now,
          items: {
            create: totals.lines.map((line) => ({
              productId: line.productId,
              name: line.name,
              sku: skus.get(line.productId) ?? "",
              unitGross: line.unitGross,
              regularUnitGross: line.regularUnitGross,
              vatRate: line.vatRate,
              quantity: line.quantity,
              lineDiscountGross: line.lineDiscountGross,
              lineTotalGross: line.lineTotalGross,
              dispatchDays: line.dispatchDays,
              availability: line.availability,
            })),
          },
          events: { create: { type: "CREATED", actor: userId ? `customer:${userId}` : "guest" } },
          discountRedemption: discountCodeId
            ? { create: { discountCodeId, userId, emailHmac } }
            : undefined,
        },
        select: { id: true, number: true, totalGross: true, paymentMethod: true },
      });

      const consent = { source: checkoutConsentSource, userId, orderId: created.id, emailHmac };
      await tx.consent.createMany({
        data: [
          {
            ...consent,
            type: ConsentType.TERMS,
            granted: true,
            documentVersion: legal.terms,
          },
          {
            ...consent,
            type: ConsentType.PRIVACY,
            granted: true,
            documentVersion: legal.privacy,
          },
        ],
      });

      if (wantsReviewEmail) await recordReviewConsent(tx, created.id, checkoutConsentSource);

      // An online order is announced once it is paid.
      if (data.payment.method === PaymentMethod.BANK_TRANSFER) {
        await queueNewOrderEmail(tx, created.id);
      }

      if (data.consents.newsletter) {
        // For a customer who is signed in, the same consent as the switch in the account.
        if (userId) {
          const change = { source: checkoutConsentSource, orderId: created.id };
          await setAccountNewsletter(tx, userId, true, change);
        } else {
          await requestGuestNewsletter(tx, { email, orderId: created.id, now });
        }
      }

      if (userId) {
        await saveToAccount(tx, userId, data, pickupPoint);
      }

      await tx.cartItem.deleteMany({ where: { cartId } });
      await tx.cart.update({ where: { id: cartId }, data: { discountCode: null } });
      return created;
    });

    return { ok: true, order: { ...order, accessToken: access.token } };
  } catch (error) {
    if (error instanceof CheckoutRejection) {
      return error.result;
    }
    throw error;
  }
}

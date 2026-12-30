import { ProductStatus } from "@/generated/prisma/enums";
import { guestOrdersOf } from "@/lib/account/customer-records";
import { authEmails } from "@/lib/auth/emails";
import { createDeviceId, hashDeviceId, isDeviceId } from "@/lib/auth/device-cookie";
import { hashCartToken, isCartToken } from "@/lib/cart/cart-cookie";
import { mergeCarts } from "@/lib/cart/merge";
import { emailHmac } from "@/lib/crypto";
import { db } from "@/lib/db";

// What happens after every new session (sign-in, Google, the 2FA step): the device check, the
// guest cart and the guest orders. Each part is best effort and never blocks the sign-in.

export type DeviceSignIn = { deviceId: string; known: boolean; notified: boolean };

// A device is a browser with our random id cookie (src/lib/auth/device-cookie.ts). The first
// device of an account is simply remembered; any later unknown one triggers the e-mail.
export async function recordDeviceSignIn(input: {
  userId: string;
  email: string;
  cookieDeviceId: string | null | undefined;
  device: string | null;
  now?: Date;
}): Promise<DeviceSignIn> {
  const now = input.now ?? new Date();
  const deviceId = isDeviceId(input.cookieDeviceId) ? input.cookieDeviceId : createDeviceId();
  const deviceHash = hashDeviceId(deviceId);

  const known = await db.knownDevice.findUnique({
    where: { userId_deviceHash: { userId: input.userId, deviceHash } },
    select: { id: true },
  });
  if (known) {
    await db.knownDevice.update({ where: { id: known.id }, data: { lastSeenAt: now } });
    return { deviceId, known: true, notified: false };
  }

  const others = await db.knownDevice.count({ where: { userId: input.userId } });
  await db.knownDevice.create({
    data: { userId: input.userId, deviceHash, createdAt: now, lastSeenAt: now },
  });
  if (others === 0) {
    return { deviceId, known: false, notified: false };
  }
  try {
    await authEmails.newDevice(input.email, { at: now, device: input.device });
    return { deviceId, known: false, notified: true };
  } catch {
    // Logged by authEmails without the address; the sign-in goes on.
    return { deviceId, known: false, notified: false };
  }
}

// The hash of the browser's device id when the account with this e-mail has signed in from it.
export async function findKnownDevice(
  email: string,
  cookieDeviceId: string | null | undefined,
): Promise<string | null> {
  if (!isDeviceId(cookieDeviceId)) return null;
  const deviceHash = hashDeviceId(cookieDeviceId);
  const known = await db.knownDevice.count({
    where: { deviceHash, user: { email: email.trim().toLowerCase() } },
  });
  return known > 0 ? deviceHash : null;
}

// Joins the guest cart from the cookie into the account cart and deletes the guest cart. With no
// account cart yet, the guest cart simply becomes the account cart.
export async function adoptGuestCart(
  userId: string,
  guestToken: string | null | undefined,
  now = new Date(),
): Promise<"none" | "adopted" | "merged"> {
  if (!isCartToken(guestToken ?? undefined)) return "none";
  const token = guestToken as string;
  const guest = await db.cart.findUnique({
    where: { tokenHash: hashCartToken(token) },
    include: { items: { select: { productId: true, quantity: true } } },
  });
  if (!guest || guest.userId || (guest.expiresAt && guest.expiresAt <= now)) return "none";

  return db.$transaction(async (tx) => {
    const account = await tx.cart.findUnique({
      where: { userId },
      include: { items: { select: { productId: true, quantity: true } } },
    });
    if (!account) {
      await tx.cart.update({
        where: { id: guest.id },
        data: { userId, tokenHash: null, expiresAt: null },
      });
      return "adopted" as const;
    }

    const productIds = [...new Set([...account.items, ...guest.items].map((i) => i.productId))];
    const products = await tx.product.findMany({
      where: { id: { in: productIds }, status: ProductStatus.ACTIVE },
      select: { id: true, maxQuantityPerOrder: true },
    });
    const merged = mergeCarts(
      account,
      guest,
      new Map(products.map((product) => [product.id, product.maxQuantityPerOrder])),
    );
    await tx.cartItem.deleteMany({ where: { cartId: account.id } });
    await tx.cartItem.createMany({
      data: merged.items.map((item) => ({ cartId: account.id, ...item })),
    });
    await tx.cart.update({
      where: { id: account.id },
      data: { discountCode: merged.discountCode },
    });
    await tx.cart.delete({ where: { id: guest.id } });
    return "merged" as const;
  });
}

// Orders placed as a guest with the account's e-mail join the account, but only once the
// account has proven it owns the address (docs/SECURITY.md, section 3). The pseudonym is compared and
// not the address: a case-insensitive match in Prisma is ILIKE, where "_" stands for any character.
export async function attachGuestOrders(user: {
  id: string;
  email: string;
  emailVerified: boolean;
}): Promise<number> {
  if (!user.emailVerified) return 0;
  const { count } = await db.order.updateMany({
    where: guestOrdersOf(emailHmac(user.email)),
    data: { userId: user.id },
  });
  return count;
}

import { cookies } from "next/headers";
import {
  cartCookieConfig,
  cartExpiry,
  createCartToken,
  hashCartToken,
  isCartToken,
} from "@/lib/cart/cart-cookie";
import { getSession } from "@/lib/auth/session";
import { db } from "@/lib/db";

// A signed-in customer has one cart tied to the account (no cookie, no expiry); a guest has a
// cart behind the httpOnly cookie. Sign-in merges the guest cart into the account cart
// (src/lib/auth/sign-in-effects.ts).

async function sessionUserId(): Promise<string | null> {
  return (await getSession())?.user.id ?? null;
}

async function readTokenHash(): Promise<string | null> {
  const { name } = cartCookieConfig();
  const token = (await cookies()).get(name)?.value;
  return isCartToken(token) ? hashCartToken(token) : null;
}

export async function findCartId(now = new Date()): Promise<string | null> {
  const userId = await sessionUserId();
  if (userId) {
    const cart = await db.cart.findUnique({ where: { userId }, select: { id: true } });
    return cart?.id ?? null;
  }

  const tokenHash = await readTokenHash();
  if (!tokenHash) {
    return null;
  }

  const cart = await db.cart.findUnique({
    where: { tokenHash },
    select: { id: true, expiresAt: true },
  });
  return cart && (!cart.expiresAt || cart.expiresAt > now) ? cart.id : null;
}

// Whether getOrCreateCartId() would add a guest cart: a signed-in customer has at most one.
export async function needsGuestCart(): Promise<boolean> {
  return !(await sessionUserId()) && !(await findCartId());
}

// Called only from Server Actions, the one place where cookies can be written. Every change
// extends a guest cart and its cookie by the full lifetime.
export async function getOrCreateCartId(now = new Date()): Promise<string> {
  const userId = await sessionUserId();
  if (userId) {
    const cart = await db.cart.upsert({
      where: { userId },
      update: {},
      create: { userId },
      select: { id: true },
    });
    return cart.id;
  }

  const { name, options } = cartCookieConfig();
  const cookieStore = await cookies();
  const expiresAt = cartExpiry(now);

  const existingId = await findCartId(now);
  if (existingId) {
    await db.cart.update({ where: { id: existingId }, data: { expiresAt } });
    const token = cookieStore.get(name)?.value;
    if (token) {
      cookieStore.set(name, token, options);
    }
    return existingId;
  }

  const token = createCartToken();
  const cart = await db.cart.create({
    data: { tokenHash: hashCartToken(token), expiresAt },
    select: { id: true },
  });
  cookieStore.set(name, token, options);
  return cart.id;
}

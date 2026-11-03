import { cookies } from "next/headers";
import {
  cartCookieConfig,
  cartExpiry,
  createCartToken,
  hashCartToken,
  isCartToken,
} from "@/lib/cart/cart-cookie";
import { db } from "@/lib/db";

// Guest carts only. Stage 8 adds the account cart and merges the two at sign-in.

async function readTokenHash(): Promise<string | null> {
  const { name } = cartCookieConfig();
  const token = (await cookies()).get(name)?.value;
  return isCartToken(token) ? hashCartToken(token) : null;
}

export async function findCartId(now = new Date()): Promise<string | null> {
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

// Called only from Server Actions, the one place where cookies can be written. Every change
// extends the cart and the cookie by the full lifetime.
export async function getOrCreateCartId(now = new Date()): Promise<string> {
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

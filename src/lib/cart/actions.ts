"use server";

import { addToCartSchema } from "@/lib/validation/cart";

// Stage 5 adds the product to the cart here, with the salesPaused and quantity checks.
export async function addToCart(input: unknown): Promise<{ ok: boolean }> {
  return { ok: addToCartSchema.safeParse(input).success };
}

import { z } from "zod";

const productIdSchema = z.string().min(1).max(64);
// A sanity cap; the product's own maxQuantityPerOrder is checked against the database.
const quantitySchema = z.number().int().min(1).max(1000);

export const addToCartSchema = z.object({ productId: productIdSchema, quantity: quantitySchema });

export const updateCartQuantitySchema = addToCartSchema;

export const removeFromCartSchema = z.object({ productId: productIdSchema });

export const discountCodePattern = /^[A-Z0-9_-]{2,32}$/;

export const discountCodeSchema = z.object({
  code: z.string().trim().toUpperCase().regex(discountCodePattern),
});

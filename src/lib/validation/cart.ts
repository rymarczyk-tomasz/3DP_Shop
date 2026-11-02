import { z } from "zod";

export const addToCartSchema = z.object({
  productId: z.string().min(1).max(64),
  quantity: z.number().int().min(1).max(1000),
});

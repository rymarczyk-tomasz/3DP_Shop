import { z } from "zod";
import { ProductAvailability } from "@/generated/prisma/enums";

export const maxLeadTimeDays = 90;

export const productIdSchema = z.string().min(1).max(64);
export const leadTimeSchema = z.number().int().min(1).max(maxLeadTimeDays);

export const productSchema = z.object({ productId: productIdSchema });
export const visibilitySchema = productSchema.extend({ visible: z.boolean() });
export const salesPauseSchema = productSchema.extend({ paused: z.boolean() });
export const availabilitySchema = productSchema.extend({
  availability: z.enum(ProductAvailability),
  // Left out, the days saved on the product stay.
  leadTimeDays: leadTimeSchema.optional(),
});

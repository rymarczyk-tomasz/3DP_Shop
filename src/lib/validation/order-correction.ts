import { z } from "zod";
import {
  checkoutContactSchema,
  companyDetailsSchema,
  pickupPointIdSchema,
  postalAddressSchema,
} from "@/lib/validation/checkout";

// The form of /admin/zamowienia/[number]/dane: the same rules as at the checkout. What the order
// does not have, or what may not change any more, is null.
export const orderCorrectionFormSchema = z.object({
  contact: checkoutContactSchema,
  // One of the two, as the delivery method needs.
  address: postalAddressSchema.nullable(),
  pickupPointId: pickupPointIdSchema.nullable(),
  invoice: companyDetailsSchema.nullable(),
});

export type OrderCorrectionInput = z.input<typeof orderCorrectionFormSchema>;
export type OrderCorrectionData = z.output<typeof orderCorrectionFormSchema>;

export const orderCorrectionSchema = z.object({
  orderId: z.string().min(1).max(64),
  version: z.string().min(1).max(100),
  values: orderCorrectionFormSchema,
});

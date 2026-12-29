import { z } from "zod";
import { orderLinkContent } from "@/content/pl/order-link";
import { emailSchema } from "@/lib/validation/checkout";

export const orderLinkSchema = z.object({
  // "#1042" is what the e-mails and the account show.
  orderNumber: z
    .string()
    .trim()
    .regex(/^#?\s*\d{1,9}$/, orderLinkContent.validation.orderNumber)
    .transform((text) => Number(text.replace(/\D/g, ""))),
  email: emailSchema,
  purpose: z.enum(["order", "withdrawal"]),
});

export type OrderLinkInput = z.input<typeof orderLinkSchema>;
export type OrderLinkData = z.output<typeof orderLinkSchema>;

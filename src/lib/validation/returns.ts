import { z } from "zod";
import { returnsContent } from "@/content/pl/returns";
import { ReturnType } from "@/generated/prisma/enums";

const messages = returnsContent.validation;

// One form for the account and the guest order page. Quantities are checked against the order
// on the server (src/lib/returns/eligibility.ts).
export const returnRequestSchema = z
  .object({
    type: z.enum([ReturnType.WITHDRAWAL, ReturnType.COMPLAINT]),
    items: z
      .array(
        z.object({
          orderItemId: z.string().trim().min(1).max(64),
          quantity: z.coerce.number().int().min(0).max(999),
        }),
      )
      .max(100)
      // Lines left at 0 are not part of the request.
      .transform((items) => items.filter((item) => item.quantity > 0))
      .refine((items) => items.length > 0, messages.items),
    reason: z
      .string()
      .trim()
      .max(2000, messages.reasonTooLong)
      .nullable()
      .transform((value) => value || null),
    // From the form the shop rendered (src/lib/returns/return-views.ts).
    requestKey: z.string().min(1).max(64).optional(),
  })
  .superRefine((data, context) => {
    if (data.type === ReturnType.COMPLAINT && (data.reason?.length ?? 0) < 10) {
      context.addIssue({ code: "custom", path: ["reason"], message: messages.complaintReason });
    }
  });

export type ReturnRequestInput = z.input<typeof returnRequestSchema>;
export type ReturnRequestData = z.output<typeof returnRequestSchema>;

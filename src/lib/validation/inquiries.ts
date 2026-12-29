import { z } from "zod";
import { inquiryContent } from "@/content/pl/inquiries";
import { optionalPhoneSchema } from "@/lib/validation/account";
import { emailSchema } from "@/lib/validation/checkout";

const { validation: messages } = inquiryContent;

export const maxDescriptionLength = 3000;

// The question about a custom order. Photos travel next to it (src/lib/inquiries/read-form.ts).
export const inquirySchema = z.object({
  description: z
    .string()
    .trim()
    .min(20, messages.description)
    .max(maxDescriptionLength, messages.descriptionTooLong),
  equipment: z
    .string()
    .trim()
    .max(200, messages.equipmentTooLong)
    .nullable()
    .transform((value) => value || null),
  email: emailSchema,
  phone: optionalPhoneSchema,
});

export type InquiryInput = z.input<typeof inquirySchema>;
export type InquiryData = z.output<typeof inquirySchema>;

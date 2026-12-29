import { z } from "zod";
import { RequestStatus } from "@/generated/prisma/enums";
import { customerMessageField } from "@/lib/admin/customer-message";

const inquirySchema = z.object({ inquiryId: z.string().min(1).max(64) });

export const deleteInquirySchema = inquirySchema;

export const inquiryStatusSchema = inquirySchema.extend({ status: z.enum(RequestStatus) });

export const inquiryNoteSchema = inquirySchema.extend({
  note: z.string().trim().max(2000),
  orderNumber: z.int().min(1).max(2_147_483_647).nullable(),
});

export const inquiryReplySchema = inquirySchema.extend({
  message: customerMessageField,
  quoteSent: z.boolean(),
});

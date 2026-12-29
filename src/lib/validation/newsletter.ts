import { z } from "zod";
import { emailSchema } from "@/lib/validation/checkout";

export const unsubscribeRequestSchema = z.object({ email: emailSchema });

export type UnsubscribeRequest = z.output<typeof unsubscribeRequestSchema>;

export const newsletterTokenSchema = z.string().min(1).max(200);

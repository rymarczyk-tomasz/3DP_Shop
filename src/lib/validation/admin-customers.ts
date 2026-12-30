import { z } from "zod";
import { confirmationSchema } from "@/lib/validation/settings-form";

export const customerRefSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("account"), id: z.string().min(1).max(64) }),
  z.object({ kind: z.literal("guest"), orderNumber: z.int().min(1).max(2_147_483_647) }),
]);

export const customerSearchSchema = z.object({ phrase: z.string().trim().min(2).max(100) });

export const resendConfirmationSchema = z.object({ userId: z.string().min(1).max(64) });

export const deleteCustomerSchema = z.object({
  customer: customerRefSchema,
  confirmation: confirmationSchema,
});

import { z } from "zod";

// StoreSetting key, edited in the store settings from stage 12.
export const bankTransferDetailsKey = "bankTransferDetails";

export const bankTransferDetailsSchema = z.object({
  recipient: z.string().min(1),
  // Shown as entered, for example "PL61 1090 1014 0000 0712 1981 2874".
  accountNumber: z.string().min(1),
  bankName: z.string().min(1).optional(),
});

export type BankTransferDetails = z.infer<typeof bankTransferDetailsSchema>;

export function bankTransferTitle(orderNumber: number): string {
  return `Zamówienie ${orderNumber}`;
}

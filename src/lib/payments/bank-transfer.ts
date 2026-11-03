import { z } from "zod";
import { db } from "@/lib/db";

// StoreSetting key, edited in the store settings from stage 12.
export const bankTransferDetailsKey = "bankTransferDetails";

export const bankTransferDetailsSchema = z.object({
  recipient: z.string().min(1),
  // Shown as entered, for example "PL61 1090 1014 0000 0712 1981 2874".
  accountNumber: z.string().min(1),
  bankName: z.string().min(1).optional(),
});

export type BankTransferDetails = z.infer<typeof bankTransferDetailsSchema>;

// null until the owner enters the details: pages then say the details follow by e-mail.
export async function getBankTransferDetails(): Promise<BankTransferDetails | null> {
  const setting = await db.storeSetting.findUnique({ where: { key: bankTransferDetailsKey } });
  const details = bankTransferDetailsSchema.safeParse(setting?.value);
  return details.success ? details.data : null;
}

export function bankTransferTitle(orderNumber: number): string {
  return `Zamówienie ${orderNumber}`;
}

import { db } from "@/lib/db";
import {
  bankTransferDetailsKey,
  bankTransferDetailsSchema,
  type BankTransferDetails,
} from "@/lib/payments/bank-transfer";

// null until the owner enters the details: pages then say the details follow by e-mail.
export async function getBankTransferDetails(): Promise<BankTransferDetails | null> {
  const setting = await db.storeSetting.findUnique({ where: { key: bankTransferDetailsKey } });
  const details = bankTransferDetailsSchema.safeParse(setting?.value);
  return details.success ? details.data : null;
}

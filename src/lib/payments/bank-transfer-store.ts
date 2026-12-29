import type { DbClient } from "@/lib/db";
import {
  bankTransferDetailsKey,
  bankTransferDetailsSchema,
  type BankTransferDetails,
} from "@/lib/payments/bank-transfer";
import { readSetting } from "@/lib/settings/store-settings";

// null until the owner enters the details. Until then the checkout does not offer a bank transfer,
// and the page of an order placed earlier says the details follow by e-mail.
export function getBankTransferDetails(client?: DbClient): Promise<BankTransferDetails | null> {
  return readSetting(bankTransferDetailsKey, bankTransferDetailsSchema, client);
}

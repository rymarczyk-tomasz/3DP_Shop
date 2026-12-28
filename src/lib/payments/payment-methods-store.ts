import type { DbClient } from "@/lib/db";
import { getBankTransferDetails } from "@/lib/payments/bank-transfer-store";
import {
  defaultPaymentSwitches,
  paymentSwitchesKey,
  paymentSwitchesSchema,
  usablePaymentMethods,
  type CheckoutPaymentMethod,
  type PaymentSwitches,
} from "@/lib/payments/payment-methods";
import { getPaymentProvider } from "@/lib/payments/registry";
import { readSetting } from "@/lib/settings/store-settings";

export async function getPaymentSwitches(client?: DbClient): Promise<PaymentSwitches> {
  const saved = await readSetting(paymentSwitchesKey, paymentSwitchesSchema, client);
  return saved ?? defaultPaymentSwitches;
}

// What a customer can pay with now.
export async function getUsablePaymentMethods(client?: DbClient): Promise<CheckoutPaymentMethod[]> {
  const switches = await getPaymentSwitches(client);
  return usablePaymentMethods({
    switches,
    operatorMethods: getPaymentProvider().supportedMethods,
    hasBankAccount: (await getBankTransferDetails(client)) !== null,
  });
}

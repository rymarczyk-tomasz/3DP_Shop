import type { PaymentMethod } from "@/generated/prisma/enums";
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

// Nothing while the operator is not configured: a bank transfer still works then.
function operatorMethods(): readonly PaymentMethod[] {
  try {
    return getPaymentProvider().supportedMethods;
  } catch (error) {
    console.error(
      "Checkout without the payment operator",
      error instanceof Error ? error.message : "unknown",
    );
    return [];
  }
}

// What a customer can pay with now.
export async function getUsablePaymentMethods(client?: DbClient): Promise<CheckoutPaymentMethod[]> {
  const switches = await getPaymentSwitches(client);
  return usablePaymentMethods({
    switches,
    operatorMethods: operatorMethods(),
    hasBankAccount: (await getBankTransferDetails(client)) !== null,
  });
}

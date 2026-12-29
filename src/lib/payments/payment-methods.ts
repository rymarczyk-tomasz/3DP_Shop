import { z } from "zod";
import { PaymentMethod } from "@/generated/prisma/enums";

// The payment methods of the checkout, in the order customers see them. No database access, so the
// form in the panel counts them the same way as the server.

export const checkoutPaymentMethods = [
  PaymentMethod.BLIK,
  PaymentMethod.ONLINE,
  PaymentMethod.BANK_TRANSFER,
] as const;

export type CheckoutPaymentMethod = (typeof checkoutPaymentMethods)[number];

// StoreSetting key, set in the shipping and payments panel.
export const paymentSwitchesKey = "paymentMethods";

export const paymentSwitchesSchema = z.object({
  BLIK: z.boolean(),
  ONLINE: z.boolean(),
  BANK_TRANSFER: z.boolean(),
});

export type PaymentSwitches = z.infer<typeof paymentSwitchesSchema>;

// Until the owner saves the panel, every method that works is offered.
export const defaultPaymentSwitches: PaymentSwitches = {
  BLIK: true,
  ONLINE: true,
  BANK_TRANSFER: true,
};

type PaymentFacts = {
  switches: PaymentSwitches;
  // What the configured operator handles.
  operatorMethods: readonly PaymentMethod[];
  // Without an account number customers would not know where to send the money.
  hasBankAccount: boolean;
};

export function usablePaymentMethods({
  switches,
  operatorMethods,
  hasBankAccount,
}: PaymentFacts): CheckoutPaymentMethod[] {
  return checkoutPaymentMethods.filter(
    (method) =>
      switches[method] &&
      (method === PaymentMethod.BANK_TRANSFER ? hasBankAccount : operatorMethods.includes(method)),
  );
}

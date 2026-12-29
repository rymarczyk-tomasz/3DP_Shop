import type { CheckoutErrorCode } from "@/lib/types/checkout";

// What was chosen before the shop switched it off. The form keeps the value, so the customer
// hears about it at once, and not from the errors of fields that are no longer on the page.
export function unavailableChoice(
  chosen: { carrier: string; payment: string },
  offered: { carriers: readonly string[]; payments: readonly string[] },
): Extract<CheckoutErrorCode, "shipping_unavailable" | "payment_unavailable"> | null {
  if (!offered.carriers.includes(chosen.carrier)) return "shipping_unavailable";
  if (!offered.payments.includes(chosen.payment)) return "payment_unavailable";
  return null;
}

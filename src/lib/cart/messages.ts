import { cartContent } from "@/content/pl/cart";
import { formatPLN } from "@/lib/money";
import type { CartActionResult, DiscountActionResult } from "@/lib/types/cart";

type Failure = Extract<CartActionResult | DiscountActionResult, { ok: false }>;

// Turns an action failure into the Polish message shown to the customer.
export function cartErrorMessage(failure: Failure): string {
  const { errors, discountCode } = cartContent;
  switch (failure.error) {
    case "quantity_limit":
      return errors.quantity_limit(failure.maxQuantity ?? 1);
    case "rejected": {
      const reason = discountCode.rejections[failure.reason];
      return failure.reason === "below_minimum" && failure.minCartGross !== null
        ? `${reason} ${discountCode.minimum(formatPLN(failure.minCartGross))}`
        : reason;
    }
    default:
      return errors[failure.error];
  }
}

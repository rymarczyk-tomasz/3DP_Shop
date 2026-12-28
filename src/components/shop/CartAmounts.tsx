import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { formatPLN } from "@/lib/money";
import type { CartTotals } from "@/lib/types/cart";
import { SummaryRow } from "./SummaryRow";

type CartAmountsProps = {
  totals: CartTotals;
  labels: {
    products: string;
    promotion: string;
    discount: (code: string) => string;
    shipping: string;
    dispatch: string;
    dispatchDays: (days: number) => string;
  };
  // The price of the delivery, or what is known about it so far.
  shipping: ReactNode;
  // The lines above and below the list.
  className?: string;
};

// What makes up the total, in the summary of the cart and of the checkout.
export function CartAmounts({ totals, labels, shipping, className }: CartAmountsProps) {
  const { discount } = totals;
  return (
    <dl
      className={cn(
        "grid grid-cols-[1fr_auto] gap-x-4 gap-y-2 border-border text-[15px]",
        className,
      )}
    >
      <SummaryRow label={labels.products}>{formatPLN(totals.itemsGross)}</SummaryRow>
      {totals.promotionDiscountGross > 0 && (
        <SummaryRow label={labels.promotion} discount>
          −{formatPLN(totals.promotionDiscountGross)}
        </SummaryRow>
      )}
      {discount?.status === "applied" && totals.codeDiscountGross > 0 && (
        <SummaryRow label={labels.discount(discount.code)} discount>
          −{formatPLN(totals.codeDiscountGross)}
        </SummaryRow>
      )}
      <SummaryRow label={labels.shipping}>{shipping}</SummaryRow>
      {totals.dispatchDays !== null && (
        <SummaryRow label={labels.dispatch}>{labels.dispatchDays(totals.dispatchDays)}</SummaryRow>
      )}
    </dl>
  );
}

import Link from "next/link";
import type { ReactNode } from "react";
import { SummaryRow } from "@/components/shop/SummaryRow";
import { Card } from "@/components/ui/Card";
import { CoverImage } from "@/components/ui/CoverImage";
import { SectionHeading } from "@/components/ui/Heading";
import { checkoutContent } from "@/content/pl/checkout";
import { formatPLN } from "@/lib/money";
import type { CartTotals } from "@/lib/types/cart";

const { summary: content } = checkoutContent;

type CheckoutSummaryProps = {
  totals: CartTotals;
  shippingGross: number | null;
  // Consents, the submit button and any error, rendered by the form.
  children: ReactNode;
};

export function checkoutTotal(totals: CartTotals, shippingGross: number | null): number {
  return totals.totalGross + (shippingGross ?? 0);
}

export function CheckoutSummary({ totals, shippingGross, children }: CheckoutSummaryProps) {
  const { discount } = totals;

  return (
    <Card className="space-y-5 lg:sticky lg:top-[var(--sticky-offset)]">
      <SectionHeading>{content.heading}</SectionHeading>

      <ul className="space-y-3">
        {totals.lines.map((line) => (
          <li key={line.productId} className="flex items-center gap-3">
            <div className="relative size-12 shrink-0 overflow-hidden rounded-option bg-surface-2">
              <CoverImage image={line.image} sizes="48px" />
            </div>
            <p className="min-w-0 flex-1 text-[15px]">
              {line.name} <span className="text-muted">{content.quantity(line.quantity)}</span>
            </p>
            <p className="font-semibold whitespace-nowrap">{formatPLN(line.lineTotalGross)}</p>
          </li>
        ))}
      </ul>

      <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-2 border-y border-border py-4 text-[15px]">
        <SummaryRow label={content.products}>{formatPLN(totals.itemsGross)}</SummaryRow>
        {totals.promotionDiscountGross > 0 && (
          <SummaryRow label={content.promotion} discount>
            −{formatPLN(totals.promotionDiscountGross)}
          </SummaryRow>
        )}
        {discount?.status === "applied" && totals.codeDiscountGross > 0 && (
          <SummaryRow label={content.discount(discount.code)} discount>
            −{formatPLN(totals.codeDiscountGross)}
          </SummaryRow>
        )}
        <SummaryRow label={content.shipping}>
          {shippingGross === null ? "–" : formatPLN(shippingGross)}
        </SummaryRow>
        {totals.dispatchDays !== null && (
          <SummaryRow label={content.dispatch}>
            {content.dispatchDays(totals.dispatchDays)}
          </SummaryRow>
        )}
      </dl>

      <div className="flex items-baseline justify-between gap-4">
        <span className="font-semibold">{content.total}</span>
        <span className="font-display text-[32px] leading-none">
          {formatPLN(checkoutTotal(totals, shippingGross))}
        </span>
      </div>

      {children}

      <Link
        href="/koszyk"
        className="block text-center text-sm font-semibold text-accent-text underline underline-offset-4"
      >
        ← {content.backToCart}
      </Link>
    </Card>
  );
}

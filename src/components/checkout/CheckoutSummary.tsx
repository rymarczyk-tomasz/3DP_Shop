import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { Card } from "@/components/ui/Card";
import { ImagePlaceholder } from "@/components/ui/ImagePlaceholder";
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
      <h2 className="font-display text-[28px] uppercase">{content.heading}</h2>

      <ul className="space-y-3">
        {totals.lines.map((line) => (
          <li key={line.productId} className="flex items-center gap-3">
            <div className="relative size-12 shrink-0 overflow-hidden rounded-option bg-surface-2">
              {line.image ? (
                <Image
                  src={line.image.url}
                  alt={line.image.alt}
                  fill
                  sizes="48px"
                  className="object-cover"
                />
              ) : (
                <ImagePlaceholder className="size-full" />
              )}
            </div>
            <p className="min-w-0 flex-1 text-[15px]">
              {line.name} <span className="text-muted">{content.quantity(line.quantity)}</span>
            </p>
            <p className="font-semibold whitespace-nowrap">{formatPLN(line.lineTotalGross)}</p>
          </li>
        ))}
      </ul>

      <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-2 border-y border-border py-4 text-[15px]">
        <dt className="text-muted">{content.products}</dt>
        <dd className="text-right">{formatPLN(totals.itemsGross)}</dd>
        {totals.promotionDiscountGross > 0 && (
          <>
            <dt className="text-muted">{content.promotion}</dt>
            <dd className="text-right text-success">−{formatPLN(totals.promotionDiscountGross)}</dd>
          </>
        )}
        {discount?.status === "applied" && totals.codeDiscountGross > 0 && (
          <>
            <dt className="text-muted">{content.discount(discount.code)}</dt>
            <dd className="text-right text-success">−{formatPLN(totals.codeDiscountGross)}</dd>
          </>
        )}
        <dt className="text-muted">{content.shipping}</dt>
        <dd className="text-right">{shippingGross === null ? "–" : formatPLN(shippingGross)}</dd>
        {totals.dispatchDays !== null && (
          <>
            <dt className="text-muted">{content.dispatch}</dt>
            <dd className="text-right">{content.dispatchDays(totals.dispatchDays)}</dd>
          </>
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

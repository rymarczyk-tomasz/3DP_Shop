import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { DiscountCodeForm } from "@/components/shop/DiscountCodeForm";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { cartContent } from "@/content/pl/cart";
import { cartErrorMessage } from "@/lib/cart/messages";
import { formatPLN } from "@/lib/money";
import type { CartTotals } from "@/lib/types/cart";

const { summary: content } = cartContent;

// Stage 6 builds /kasa; the link already points there.
const checkoutPath = "/kasa";

function CheckoutLabel() {
  return (
    <>
      <span className="sm:hidden">{content.checkoutShort}</span>
      <span className="hidden sm:inline">{content.checkout}</span>
    </>
  );
}

// signedIn comes from the server: the cart page is dynamic, and a signed-in customer does not
// need the guest note.
export function CartSummary({ totals, signedIn }: { totals: CartTotals; signedIn: boolean }) {
  const { discount } = totals;
  const storedRejection =
    discount?.status === "rejected"
      ? cartErrorMessage({
          ok: false,
          error: "rejected",
          reason: discount.reason,
          minCartGross: discount.minCartGross,
        })
      : null;
  const blockers = totals.checkoutBlockers.filter((blocker) => blocker !== "empty");
  const freeShipping = totals.freeShippingByCode || totals.freeShipping?.qualifies;

  return (
    <Card className="space-y-5 lg:sticky lg:top-[var(--sticky-offset)]">
      <h2 className="font-display text-[28px] uppercase">{content.heading}</h2>

      <DiscountCodeForm storedCode={discount?.code ?? null} storedRejection={storedRejection} />

      <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-2 border-b border-border pb-4 text-[15px]">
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
        <dd className="text-right">
          {freeShipping ? content.shippingFree : content.shippingNextStep}
        </dd>
        {totals.dispatchDays !== null && (
          <>
            <dt className="text-muted">{content.dispatch}</dt>
            <dd className="text-right">{content.dispatchDays(totals.dispatchDays)}</dd>
          </>
        )}
      </dl>

      <p className="flex items-baseline justify-between gap-4">
        <span className="font-semibold">{content.total}</span>
        <span className="font-display text-[40px] leading-none">
          {formatPLN(totals.totalGross)}
        </span>
      </p>

      {blockers.length > 0 ? (
        <div className="space-y-2">
          <Button size="lg" className="w-full" disabled aria-describedby="checkout-blockers">
            <CheckoutLabel />
            <ArrowRight aria-hidden className="size-5" />
          </Button>
          <ul id="checkout-blockers" className="space-y-1 text-sm text-danger">
            {blockers.map((blocker) => (
              <li key={blocker}>{content.checkoutBlockers[blocker]}</li>
            ))}
          </ul>
        </div>
      ) : (
        <ButtonLink href={checkoutPath} size="lg" className="w-full">
          <CheckoutLabel />
          <ArrowRight aria-hidden className="size-5" />
        </ButtonLink>
      )}

      {!signedIn && (
        <p className="text-center text-[13px] text-muted">
          {content.guestNote} ·{" "}
          <Link href="/logowanie" className="text-accent-text underline">
            {content.login}
          </Link>
          {content.loginNote}
        </p>
      )}
    </Card>
  );
}

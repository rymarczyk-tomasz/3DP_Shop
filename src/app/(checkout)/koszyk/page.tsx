import { ShoppingCart } from "lucide-react";
import { PendingOrderBanner } from "@/components/order/PendingOrderBanner";
import { CartCountSync } from "@/components/shop/CartCountSync";
import { CartLineItem } from "@/components/shop/CartLineItem";
import { CartSummary } from "@/components/shop/CartSummary";
import { FreeShippingBar } from "@/components/shop/FreeShippingBar";
import { ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { cartContent } from "@/content/pl/cart";
import { getSession } from "@/lib/auth/session";
import { findCartId } from "@/lib/cart/cart-store";
import { loadCartView } from "@/lib/cart/cart-view";
import { buildPageMetadata } from "@/lib/seo/metadata";

export const metadata = buildPageMetadata({
  title: cartContent.meta.title,
  description: cartContent.meta.description,
  path: cartContent.path,
  noindex: true,
});

export default async function CartPage() {
  const [{ totals, removedNames }, session] = await Promise.all([
    loadCartView(await findCartId()),
    getSession(),
  ]);

  return (
    <div className="page-shell py-8">
      <CartCountSync count={totals.itemCount} />
      <h1 className="mb-6 font-display text-[32px] uppercase md:text-5xl">
        {cartContent.heading}{" "}
        {totals.itemCount > 0 && (
          <span className="text-muted">{cartContent.itemCount(totals.itemCount)}</span>
        )}
      </h1>

      <PendingOrderBanner />

      {removedNames.length > 0 && (
        <p role="status" className="mb-4 rounded-option bg-info-soft px-4 py-3 text-sm text-info">
          {cartContent.removedProducts(removedNames)}
        </p>
      )}

      {totals.lines.length === 0 ? (
        <Card className="mx-auto max-w-xl space-y-4 text-center">
          <ShoppingCart aria-hidden className="mx-auto size-10 text-muted" />
          <h2 className="font-display text-[28px] uppercase">{cartContent.empty.heading}</h2>
          <p className="text-muted">{cartContent.empty.text}</p>
          <ButtonLink href="/">{cartContent.empty.cta}</ButtonLink>
        </Card>
      ) : (
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_400px]">
          <div className="space-y-3">
            {totals.freeShipping && (
              <FreeShippingBar progress={totals.freeShipping} byCode={totals.freeShippingByCode} />
            )}
            <ul className="space-y-3">
              {totals.lines.map((line) => (
                <CartLineItem key={line.productId} line={line} />
              ))}
            </ul>
          </div>
          <CartSummary totals={totals} signedIn={session !== null} />
        </div>
      )}
    </div>
  );
}

import { redirect } from "next/navigation";
import { CheckoutClosed } from "@/components/checkout/CheckoutClosed";
import { CheckoutForm } from "@/components/checkout/CheckoutForm";
import { PendingOrderBanner } from "@/components/order/PendingOrderBanner";
import { PageHeading } from "@/components/ui/Heading";
import { checkoutContent as content } from "@/content/pl/checkout";
import { loadCheckoutPrefill } from "@/lib/account/checkout-prefill";
import { getSession } from "@/lib/auth/session";
import { findCartId } from "@/lib/cart/cart-store";
import { getShopDetails } from "@/lib/catalog/cached";
import { loadCheckoutView } from "@/lib/checkout/checkout-view";
import { buildPageMetadata } from "@/lib/seo/metadata";

export const metadata = buildPageMetadata({
  title: content.meta.title,
  description: content.meta.description,
  path: content.path,
  noindex: true,
});

export default async function CheckoutPage() {
  const {
    totals,
    shippingOptions,
    paymentMethods,
    pickupPointMap,
    legalVersions,
    asksReviewConsent,
  } = await loadCheckoutView(await findCartId());
  // An empty cart, a paused product or a quantity over the limit is sorted out in the cart.
  if (totals.lines.length === 0 || totals.checkoutBlockers.length > 0) {
    redirect("/koszyk");
  }
  const session = await getSession();
  const prefill = session ? await loadCheckoutPrefill(session.user.id) : null;

  const canOrder = shippingOptions.some(({ available }) => available) && paymentMethods.length > 0;

  return (
    <div className="page-shell py-8">
      <PageHeading className="mb-6">{content.heading}</PageHeading>
      <PendingOrderBanner />
      {canOrder ? (
        <CheckoutForm
          totals={totals}
          shippingOptions={shippingOptions}
          paymentMethods={paymentMethods}
          pickupPointMap={pickupPointMap}
          legalVersions={legalVersions}
          asksReviewConsent={asksReviewConsent}
          prefill={prefill}
        />
      ) : (
        <CheckoutClosed contact={(await getShopDetails()).contact} />
      )}
    </div>
  );
}

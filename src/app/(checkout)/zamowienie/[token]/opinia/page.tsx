import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ReviewPage } from "@/components/reviews/ReviewPage";
import { reviewsContent } from "@/content/pl/reviews";
import { findOrderIdByAccessToken } from "@/lib/orders/order-access";
import { orderPagePath } from "@/lib/orders/order-path";
import { privatePageMetadata } from "@/lib/seo/metadata";

export const metadata: Metadata = {
  ...privatePageMetadata(reviewsContent.form.metaTitle),
  // The token is in the address.
  referrer: "no-referrer",
};

type PageProps = { params: Promise<{ token: string }> };

export default async function GuestReviewPage({ params }: PageProps) {
  const { token } = await params;
  const orderId = await findOrderIdByAccessToken(token);
  if (!orderId) notFound();
  return (
    <div className="page-shell py-8">
      <div className="mx-auto max-w-3xl">
        <ReviewPage
          orderId={orderId}
          target={{ kind: "guest", token }}
          backHref={orderPagePath(token)}
        />
      </div>
    </div>
  );
}

import { ReviewForm } from "@/components/reviews/ReviewForm";
import { ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { PageHeading } from "@/components/ui/Heading";
import { reviewsContent } from "@/content/pl/reviews";
import { loadReviewForm } from "@/lib/reviews/order-reviews";
import type { OrderTarget } from "@/lib/types/orders";

const { form: content, links } = reviewsContent;

type ReviewPageProps = {
  // Checked by the page: the order of the session's customer or of the token in the address.
  orderId: string;
  target: OrderTarget;
  backHref: string;
};

// The reviews of one order, in the account and behind the link of a guest.
export async function ReviewPage({ orderId, target, backHref }: ReviewPageProps) {
  const data = await loadReviewForm(orderId);
  return (
    <div className="space-y-5">
      <PageHeading>{data ? content.title(data.orderNumber) : links.write}</PageHeading>
      <Card>{data ? <ReviewForm data={data} target={target} /> : <p>{content.closed}</p>}</Card>
      <ButtonLink href={backHref} variant="secondary">
        {content.backToOrder}
      </ButtonLink>
    </div>
  );
}

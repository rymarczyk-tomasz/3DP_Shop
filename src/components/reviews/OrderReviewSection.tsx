import { ButtonLink } from "@/components/ui/Button";
import { SectionCard } from "@/components/ui/SectionCard";
import { TextLink } from "@/components/ui/TextLink";
import { reviewsContent } from "@/content/pl/reviews";
import type { OrderReviewLinks } from "@/lib/types/reviews";

const { orderSection: content, links: labels } = reviewsContent;

// On the order page of a guest: the way to the form, and out of the e-mail while it has not gone.
export function OrderReviewSection({ links, href }: { links: OrderReviewLinks; href: string }) {
  const { review, withdrawalPath } = links;
  if (!review && !withdrawalPath) return null;
  return (
    <SectionCard title={content.title}>
      {review && (
        <>
          <p>{content[review]}</p>
          <ButtonLink href={href} variant="secondary">
            {labels[review]}
          </ButtonLink>
        </>
      )}
      {withdrawalPath && (
        <p className="text-sm text-muted">
          {content.withdraw} <TextLink href={withdrawalPath}>{labels.withdraw}</TextLink>
        </p>
      )}
    </SectionCard>
  );
}

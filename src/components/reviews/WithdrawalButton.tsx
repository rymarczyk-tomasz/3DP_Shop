"use client";

import { Button, ButtonLink } from "@/components/ui/Button";
import { FormAlert } from "@/components/ui/FormAlert";
import { ResultAlert } from "@/components/ui/ResultAlert";
import { reviewsContent } from "@/content/pl/reviews";
import { withdrawReviewRequestAction } from "@/lib/reviews/actions";
import { useRequest } from "@/lib/use-request";

const { withdrawal: content } = reviewsContent;

// The step that takes the consent back, on the page behind the link.
export function WithdrawalButton({ token, text }: { token: string; text: string }) {
  const request = useRequest(content.errors);
  if (request.done) {
    return (
      <>
        <ResultAlert tone="success">{content.done}</ResultAlert>
        <ButtonLink href="/" variant="secondary">
          {content.backToShop}
        </ButtonLink>
      </>
    );
  }
  return (
    <>
      <p>{text}</p>
      {request.failure && <FormAlert tone="error">{request.failure}</FormAlert>}
      <Button
        disabled={request.pending}
        onClick={() => void request.run(() => withdrawReviewRequestAction(token))}
      >
        {request.pending ? content.pending : content.submit}
      </Button>
    </>
  );
}

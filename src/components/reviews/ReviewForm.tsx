"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { Controller, useForm } from "react-hook-form";
import { ReviewStatusBadge } from "@/components/reviews/ReviewStatusBadge";
import { FormAlert } from "@/components/ui/FormAlert";
import { Input } from "@/components/ui/Input";
import { ResultAlert } from "@/components/ui/ResultAlert";
import { StarRatingInput } from "@/components/ui/StarRatingInput";
import { Stars } from "@/components/ui/Stars";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { Textarea } from "@/components/ui/Textarea";
import { reviewsContent } from "@/content/pl/reviews";
import { fieldProps } from "@/lib/form-field";
import { submitReviewsAction } from "@/lib/reviews/actions";
import type { OrderTarget } from "@/lib/types/orders";
import type { ReviewFormData, WrittenReview } from "@/lib/types/reviews";
import { useRequest } from "@/lib/use-request";
import { reviewFormSchema, type ReviewFormValues } from "@/lib/validation/reviews";

const { form: content, errors, stars, rejectionReason, rejectionReasons } = reviewsContent;

const labelOf = (rating: number) =>
  content.starLabel(rating, content.ratingLabels[rating - 1] ?? "");

function Written({ name, review }: { name: string; review: WrittenReview }) {
  return (
    <section className="space-y-2 rounded-option bg-bg p-4">
      <h2 className="font-semibold wrap-break-word">{name}</h2>
      <div className="flex flex-wrap items-center gap-3">
        <Stars rating={review.rating} label={stars(review.rating)} />
        <ReviewStatusBadge status={review.status} />
      </div>
      {review.body && <p className="wrap-anywhere whitespace-pre-line">{review.body}</p>}
      {review.rejectionReason && (
        <p className="text-sm text-muted">
          {rejectionReason(rejectionReasons[review.rejectionReason])}
        </p>
      )}
    </section>
  );
}

type ReviewFormProps = { data: ReviewFormData; target: OrderTarget };

// Every product of one order: what was written already, and a form for the rest.
export function ReviewForm({ data, target }: ReviewFormProps) {
  const router = useRouter();
  const request = useRequest(errors);
  const open = data.items.filter(({ review }) => review === null);
  const form = useForm<ReviewFormValues>({
    resolver: zodResolver(reviewFormSchema),
    mode: "onTouched",
    defaultValues: {
      authorName: data.authorName,
      reviews: open.map(({ productId }) => ({ productId, rating: null, body: "" })),
    },
  });
  const written = data.items.flatMap(({ productId, name, review }) =>
    review ? [<Written key={productId} name={name} review={review} />] : [],
  );

  const submit = form.handleSubmit(async ({ authorName, reviews }) => {
    await request.run(async () => {
      const answer = await submitReviewsAction(target, {
        authorName,
        reviews: reviews.filter(({ rating }) => rating !== null),
      });
      // The page then lists what has just been saved.
      if (answer.ok) router.refresh();
      return answer;
    });
  });

  return (
    <div className="space-y-5">
      {request.done && <ResultAlert tone="success">{content.sent}</ResultAlert>}
      {written.length > 0 && (
        <>
          {written}
          <p className="text-sm text-muted">{content.change}</p>
        </>
      )}
      {!request.done && open.length > 0 && (
        <form onSubmit={submit} noValidate className="space-y-6">
          <p className="text-muted">{content.intro}</p>
          {open.map(({ productId, name }, index) => (
            <section key={productId} className="space-y-3 border-t border-border pt-5">
              <h2 className="font-semibold wrap-break-word">{name}</h2>
              <Controller
                control={form.control}
                name={`reviews.${index}.rating`}
                render={({ field, fieldState }) => (
                  <StarRatingInput
                    ref={field.ref}
                    legend={content.rating}
                    name={field.name}
                    value={field.value}
                    onChange={field.onChange}
                    labelOf={labelOf}
                    error={fieldState.error?.message}
                  />
                )}
              />
              <Textarea
                label={content.body}
                hint={content.bodyHint}
                rows={4}
                {...fieldProps(form, `reviews.${index}.body`)}
              />
            </section>
          ))}
          <div className="border-t border-border pt-5">
            <Input
              label={content.authorName}
              hint={content.authorNameHint}
              autoComplete="off"
              {...fieldProps(form, "authorName")}
            />
          </div>
          {request.failure && <FormAlert tone="error">{request.failure}</FormAlert>}
          <SubmitButton disabled={request.pending}>
            {request.pending ? content.submitting : content.submit}
          </SubmitButton>
        </form>
      )}
    </div>
  );
}

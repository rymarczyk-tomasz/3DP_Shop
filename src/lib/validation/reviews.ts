import { z } from "zod";
import { reviewsContent } from "@/content/pl/reviews";
import { authorNamePattern, maxAuthorNameLength, maxReviewLength } from "@/lib/reviews/limits";

const { errors } = reviewsContent.form;

// Control characters other than a new line, and marks that turn the direction of the text around.
const invisible = /[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g;

const plainText = (text: string) => text.replace(/\r\n?/g, "\n").replace(invisible, " ").trim();

export const authorNameSchema = z
  .string()
  .trim()
  .min(1, errors.nameRequired)
  .max(maxAuthorNameLength, errors.nameTooLong(maxAuthorNameLength))
  .regex(authorNamePattern, errors.name);

export const reviewBodySchema = z
  .string()
  .max(maxReviewLength, errors.bodyTooLong(maxReviewLength))
  .transform((text) => plainText(text) || null);

export const reviewsSchema = z.object({
  authorName: authorNameSchema,
  reviews: z
    .array(
      z.object({
        productId: z.string().min(1).max(64),
        rating: z.number().int().min(1).max(5),
        body: reviewBodySchema,
      }),
    )
    .min(1)
    .max(100)
    .refine(
      (reviews) => new Set(reviews.map(({ productId }) => productId)).size === reviews.length,
    ),
});

export type ReviewsData = z.output<typeof reviewsSchema>;

// The form in the browser: every product of the order, of which the customer rates some.
export const reviewFormSchema = z
  .object({
    authorName: authorNameSchema,
    reviews: z.array(
      z
        .object({
          productId: z.string(),
          // Null: not rated.
          rating: z.number().int().min(1).max(5).nullable(),
          body: z.string().max(maxReviewLength, errors.bodyTooLong(maxReviewLength)),
        })
        .superRefine(({ rating, body }, context) => {
          if (rating === null && body.trim()) {
            context.addIssue({ code: "custom", message: errors.ratingMissing, path: ["rating"] });
          }
        }),
    ),
  })
  .superRefine(({ reviews }, context) => {
    if (reviews.every(({ rating, body }) => rating === null && !body.trim())) {
      context.addIssue({
        code: "custom",
        message: errors.nothingRated,
        path: ["reviews", 0, "rating"],
      });
    }
  });

export type ReviewFormValues = z.input<typeof reviewFormSchema>;

export const withdrawalTokenSchema = z.string().min(1).max(300);

import { z } from "zod";

export const reviewsFormSchema = z.object({ enabled: z.boolean(), collectConsent: z.boolean() });

export type ReviewsFormData = z.output<typeof reviewsFormSchema>;

export const updateReviewsSchema = z.object({
  version: z.string().min(1).max(100),
  reviews: reviewsFormSchema,
});

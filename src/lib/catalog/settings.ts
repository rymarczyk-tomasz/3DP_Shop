import { z } from "zod";

export const allegroRatingKey = "allegroRating";

export const allegroRatingSchema = z.object({
  score: z.number().min(0).max(5),
  count: z.number().int().nonnegative(),
});

export type AllegroRating = z.infer<typeof allegroRatingSchema>;

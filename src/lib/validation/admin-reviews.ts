import { z } from "zod";
import { ReviewStatus } from "@/generated/prisma/enums";
import { reviewRejectionReasons } from "@/lib/types/reviews";

const seen = {
  reviewId: z.string().min(1).max(64),
  // The status on the page of the admin, so a decision is never about something else.
  seenStatus: z.enum(ReviewStatus),
};

export const publishReviewSchema = z.object(seen);

export const rejectReviewSchema = z.object({ ...seen, reason: z.enum(reviewRejectionReasons) });

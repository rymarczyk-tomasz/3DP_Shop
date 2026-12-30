import { z } from "zod";
import { ReviewStatus } from "@/generated/prisma/enums";
import { reviewRejectionReasons } from "@/lib/types/reviews";

const seen = {
  reviewId: z.string().min(1).max(64),
  // What the page of the admin shows, so a decision is never about something else. The time tells
  // apart two decisions that ended in the same status.
  seenStatus: z.enum(ReviewStatus),
  seenModeratedAt: z.date().nullable(),
};

export const publishReviewSchema = z.object(seen);

export const rejectReviewSchema = z.object({ ...seen, reason: z.enum(reviewRejectionReasons) });

"use server";

import { decideReview } from "@/lib/admin/reviews";
import { catalogActionRunner } from "@/lib/admin/run-catalog-action";
import type { AdminActionResult } from "@/lib/types/admin";
import { reviewActionRefusals, type ReviewActionRefusal } from "@/lib/types/admin-reviews";
import { publishReviewSchema, rejectReviewSchema } from "@/lib/validation/admin-reviews";

type ReviewActionResult = Promise<AdminActionResult<{ changed: boolean }, ReviewActionRefusal>>;

const runReviewAction = catalogActionRunner(reviewActionRefusals);

export async function publishReview(input: unknown): ReviewActionResult {
  return runReviewAction("review-publish", publishReviewSchema, input, (data, actor) =>
    decideReview({ ...data, reason: null }, actor),
  );
}

// Before the publication or after it.
export async function rejectReview(input: unknown): ReviewActionResult {
  return runReviewAction("review-reject", rejectReviewSchema, input, (data, actor) =>
    decideReview(data, actor),
  );
}

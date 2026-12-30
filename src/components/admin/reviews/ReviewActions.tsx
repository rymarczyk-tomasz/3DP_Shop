"use client";

import { useState } from "react";
import { ActionDialog } from "@/components/admin/ActionDialog";
import { useDialogAction } from "@/components/admin/use-action-dialog";
import { ActionStatus } from "@/components/ui/ActionStatus";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Select";
import { adminReviewsContent, reviewActionErrors } from "@/content/pl/admin-reviews";
import { reviewsContent } from "@/content/pl/reviews";
import { publishReview, rejectReview } from "@/lib/admin/review-actions";
import type { AdminReviewRow } from "@/lib/types/admin-reviews";
import { reviewRejectionReasons } from "@/lib/types/reviews";

const { actions: content } = adminReviewsContent;

type ReviewActionsProps = {
  review: Pick<AdminReviewRow, "id" | "status" | "moderatedAt" | "productName">;
};

// Publishing asks nothing: it can be taken back. A rejection needs its reason.
export function ReviewActions({ review }: ReviewActionsProps) {
  const { id, status, moderatedAt, productName } = review;
  const {
    open,
    show,
    submit,
    run,
    pending,
    dialog,
    status: result,
  } = useDialogAction<"reject", keyof typeof reviewActionErrors>(reviewActionErrors);
  const [reason, setReason] = useState("");
  const texts = status === "APPROVED" ? content.takeDown : content.reject;
  const seen = { reviewId: id, seenStatus: status, seenModeratedAt: moderatedAt };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-3">
        {status !== "APPROVED" && (
          <Button
            size="sm"
            disabled={pending}
            aria-label={content.publishOf(productName)}
            onClick={() =>
              run(
                () => publishReview(seen),
                () => content.published,
              )
            }
          >
            {content.publish}
          </Button>
        )}
        {status !== "REJECTED" && (
          <Button size="sm" variant="secondary" disabled={pending} onClick={() => show("reject")}>
            {texts.button}
          </Button>
        )}
      </div>
      <ActionStatus {...result} />
      <ActionDialog
        {...dialog}
        texts={texts}
        open={open === "reject"}
        danger
        submitDisabled={reason === ""}
        onSubmit={() =>
          submit(
            () => rejectReview({ ...seen, reason }),
            () => {
              setReason("");
              return texts.done;
            },
          )
        }
      >
        <Select
          label={content.reason}
          value={reason}
          required
          onChange={(event) => setReason(event.target.value)}
        >
          <option value="">{content.chooseReason}</option>
          {reviewRejectionReasons.map((value) => (
            <option key={value} value={value}>
              {reviewsContent.rejectionReasons[value]}
            </option>
          ))}
        </Select>
      </ActionDialog>
    </div>
  );
}

"use client";

import { useState } from "react";
import { ActionDialog, type OpenActionDialog } from "@/components/admin/ActionDialog";
import { RadioCard } from "@/components/ui/RadioCard";
import { adminRefundsContent } from "@/content/pl/admin-refunds";
import { formatPLN } from "@/lib/money";

const { resolve: content } = adminRefundsContent;

const outcomes = ["succeeded", "failed"] as const;

type Outcome = (typeof outcomes)[number];

type ResolveDialogProps = OpenActionDialog & {
  amountGross: number;
  // false while a refund without any answer may still appear at the operator.
  canFail: boolean;
  onSubmit: (outcome: Outcome) => void;
};

// The admin says what the operator's panel shows about a refund without a notification.
export function ResolveDialog({ amountGross, canFail, onSubmit, ...dialog }: ResolveDialogProps) {
  // Nothing is chosen in advance: either answer changes the books.
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  return (
    <ActionDialog
      {...dialog}
      open
      texts={{ ...content, description: content.description(formatPLN(amountGross)) }}
      submitDisabled={outcome === null}
      onSubmit={() => {
        if (outcome) onSubmit(outcome);
      }}
    >
      <fieldset className="space-y-3">
        <legend className="mb-2 font-semibold">{content.legend}</legend>
        {outcomes
          .filter((option) => canFail || option !== "failed")
          .map((option) => (
            <RadioCard
              key={option}
              name="refund-outcome"
              value={option}
              checked={outcome === option}
              onChange={() => setOutcome(option)}
              label={content[option]}
            />
          ))}
        {!canFail && <p className="text-sm text-muted">{content.failedLater}</p>}
      </fieldset>
    </ActionDialog>
  );
}

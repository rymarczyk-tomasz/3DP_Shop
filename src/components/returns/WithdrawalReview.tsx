"use client";

import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/Button";
import { FormAlert } from "@/components/ui/FormAlert";
import { withdrawalContent } from "@/content/pl/withdrawal";
import { returnsContent } from "@/content/pl/returns";
import { formatDatePL } from "@/lib/dates";
import type { ReturnFormData } from "@/lib/returns/return-views";
import type { ReturnRequestData } from "@/lib/validation/returns";

const { review: content } = withdrawalContent;

type WithdrawalReviewProps = {
  data: ReturnFormData;
  request: ReturnRequestData;
  pending: boolean;
  error: string | null;
  onConfirm: () => void;
  onBack: () => void;
};

// The second step of a withdrawal: the statement as it will be recorded, and the button that
// makes it. Nothing is sent before this button.
export function WithdrawalReview({
  data,
  request,
  pending,
  error,
  onConfirm,
  onBack,
}: WithdrawalReviewProps) {
  const heading = useRef<HTMLHeadingElement>(null);
  // The button of the first step is gone.
  useEffect(() => heading.current?.focus(), []);
  const names = new Map(data.items.map((item) => [item.id, item.name]));

  return (
    <section className="space-y-5">
      <h2 ref={heading} tabIndex={-1} className="text-xl font-semibold outline-none">
        {content.heading}
      </h2>
      <div className="space-y-4 rounded-option border border-border p-4">
        <p>{content.statement}</p>
        <ul className="space-y-1">
          {request.items.map((item) => (
            <li key={item.orderItemId} className="flex justify-between gap-4 font-semibold">
              <span className="min-w-0 wrap-anywhere">{names.get(item.orderItemId)}</span>
              <span className="shrink-0">{returnsContent.form.pieces(item.quantity)}</span>
            </li>
          ))}
        </ul>
        <dl className="space-y-1">
          {[
            [content.order, content.orderOf(data.orderNumber, formatDatePL(data.orderedAt))],
            [content.name, data.customerName],
            [content.reason, request.reason],
          ].map(
            ([label, value]) =>
              value && (
                <div key={label}>
                  <dt className="inline text-muted">{label}: </dt>
                  <dd className="inline wrap-anywhere whitespace-pre-line">{value}</dd>
                </div>
              ),
          )}
        </dl>
      </div>
      <p className="text-sm text-muted">{content.confirmation}</p>
      {error && <FormAlert tone="error">{error}</FormAlert>}
      <div className="flex flex-wrap gap-3">
        <Button onClick={onConfirm} disabled={pending}>
          {pending ? content.confirming : content.confirm}
        </Button>
        <Button variant="secondary" onClick={onBack} disabled={pending}>
          {content.back}
        </Button>
      </div>
    </section>
  );
}

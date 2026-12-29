"use client";

import { useState, type FormEvent } from "react";
import { ActionStatus } from "@/components/admin/ActionStatus";
import { useAdminAction } from "@/components/admin/use-admin-action";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Textarea";
import { adminInquiriesContent, inquiryActionErrors } from "@/content/pl/admin-inquiries";
import { saveInquiryNote } from "@/lib/admin/inquiry-actions";
import { parseOrderNumber } from "@/lib/admin/order-paths";
import type { AdminInquiryDetails } from "@/lib/types/admin-inquiries";

const { note: content } = adminInquiriesContent;

type InquiryNoteFormProps = {
  inquiry: Pick<AdminInquiryDetails, "id" | "note" | "orderNumber">;
};

// What the shop writes down about an inquiry: a note and the order it led to.
export function InquiryNoteForm({ inquiry }: InquiryNoteFormProps) {
  const [note, setNote] = useState(inquiry.note ?? "");
  const [order, setOrder] = useState(inquiry.orderNumber ? String(inquiry.orderNumber) : "");
  const [orderInvalid, setOrderInvalid] = useState(false);
  const { message, pending, run, messageRef } = useAdminAction(inquiryActionErrors);

  function submit(event: FormEvent) {
    event.preventDefault();
    const typed = order.trim().replace(/^#/, "");
    const orderNumber = typed === "" ? null : parseOrderNumber(typed);
    const invalid = typed !== "" && orderNumber === null;
    setOrderInvalid(invalid);
    if (invalid) return;
    run(
      () => saveInquiryNote({ inquiryId: inquiry.id, note, orderNumber }),
      () => content.saved,
    );
  }

  return (
    <form onSubmit={submit} className="flex flex-col items-start gap-3 *:first:w-full">
      <Textarea
        label={content.label}
        hint={content.hint}
        value={note}
        maxLength={2000}
        onChange={(event) => setNote(event.target.value)}
      />
      <Input
        label={content.order}
        hint={content.orderHint}
        error={orderInvalid ? content.orderInvalid : undefined}
        value={order}
        inputMode="numeric"
        autoComplete="off"
        maxLength={11}
        className="max-w-48"
        onChange={(event) => setOrder(event.target.value)}
      />
      <Button type="submit" variant="secondary" disabled={pending}>
        {pending ? content.saving : content.save}
      </Button>
      <ActionStatus message={message} messageRef={messageRef} className="empty:hidden" />
    </form>
  );
}

"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ActionDialog } from "@/components/admin/ActionDialog";
import { ActionStatus } from "@/components/admin/ActionStatus";
import { useDialogAction } from "@/components/admin/use-action-dialog";
import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Checkbox";
import { LabelHeading } from "@/components/ui/Heading";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import {
  adminInquiriesContent,
  inquiryActionErrors,
  inquiryStatusLabels,
} from "@/content/pl/admin-inquiries";
import { RequestStatus } from "@/generated/prisma/enums";
import { deleteInquiry, replyToInquiry, setInquiryStatus } from "@/lib/admin/inquiry-actions";
import type { AdminInquiryDetails } from "@/lib/types/admin-inquiries";

const { actions: content } = adminInquiriesContent;

type InquiryActionsProps = {
  inquiry: Pick<AdminInquiryDetails, "id" | "status" | "email">;
  // The list to go back to once the inquiry is gone.
  listHref: string;
};

// The status, the reply and the removal of one inquiry.
export function InquiryActions({ inquiry, listHref }: InquiryActionsProps) {
  const { id: inquiryId, status, email } = inquiry;
  const router = useRouter();
  const {
    open,
    show,
    submit,
    run,
    pending,
    dialog,
    status: result,
  } = useDialogAction<"reply" | "remove", keyof typeof inquiryActionErrors>(inquiryActionErrors);
  // Kept here and not in the dialog: a failed action or a closed dialog loses nothing.
  const [message, setMessage] = useState("");
  const [quoteSent, setQuoteSent] = useState(true);

  return (
    <section className="space-y-3">
      <LabelHeading>{content.heading}</LabelHeading>
      <form
        className="flex flex-wrap items-end gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          const next = new FormData(event.currentTarget).get("status");
          run(
            () => setInquiryStatus({ inquiryId, status: next }),
            () => content.status.done,
          );
        }}
      >
        <div className="min-w-48 grow sm:grow-0">
          {/* The key shows the status set by a reply. */}
          <Select key={status} label={content.status.label} name="status" defaultValue={status}>
            {Object.values(RequestStatus).map((value) => (
              <option key={value} value={value}>
                {inquiryStatusLabels[value]}
              </option>
            ))}
          </Select>
        </div>
        <Button type="submit" variant="secondary" disabled={pending}>
          {content.status.submit}
        </Button>
      </form>
      <div className="flex flex-wrap gap-3">
        <Button onClick={() => show("reply")}>{content.reply.button}</Button>
        <Button variant="danger" onClick={() => show("remove")}>
          {content.remove.button}
        </Button>
      </div>
      <ActionStatus {...result} />

      <ActionDialog
        {...dialog}
        texts={{ ...content.reply, description: content.reply.description(email) }}
        open={open === "reply"}
        onSubmit={() =>
          submit(
            () => replyToInquiry({ inquiryId, message, quoteSent }),
            ({ copySent }) => {
              setMessage("");
              return copySent ? content.reply.done : content.reply.withoutCopy;
            },
          )
        }
      >
        <Textarea
          label={content.reply.label}
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          required
          maxLength={5000}
          rows={8}
        />
        <Checkbox
          label={content.reply.quoteSent}
          checked={quoteSent}
          onChange={(event) => setQuoteSent(event.target.checked)}
        />
      </ActionDialog>
      <ActionDialog
        {...dialog}
        texts={content.remove}
        open={open === "remove"}
        danger
        onSubmit={() =>
          submit(
            () => deleteInquiry({ inquiryId }),
            () => {
              // This page is about something that no longer exists.
              router.replace(listHref);
              return "";
            },
          )
        }
      />
    </section>
  );
}

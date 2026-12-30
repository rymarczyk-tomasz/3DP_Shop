"use client";

import { useAdminAction } from "@/components/admin/use-admin-action";
import { ActionStatus } from "@/components/ui/ActionStatus";
import { Button } from "@/components/ui/Button";
import { LabelHeading } from "@/components/ui/Heading";
import { adminCustomersContent, customerActionErrors } from "@/content/pl/admin-customers";
import { resendConfirmationLink } from "@/lib/admin/customer-actions";

const { confirmation: content } = adminCustomersContent;

type ConfirmationLinkProps = { userId: string; linkFailed: boolean };

// For an account whose e-mail nobody confirmed. There is no button that confirms it by hand: a
// confirmed account gets the guest orders of its address, so only its owner may do that.
export function ConfirmationLink({ userId, linkFailed }: ConfirmationLinkProps) {
  const { message, pending, run, messageRef } = useAdminAction(customerActionErrors);
  return (
    <section className="space-y-3">
      <LabelHeading>{content.heading}</LabelHeading>
      {linkFailed && <p className="font-semibold text-danger">{content.failed}</p>}
      <p className="text-muted">{content.text}</p>
      <Button
        variant="secondary"
        size="sm"
        disabled={pending}
        onClick={() =>
          run(
            () => resendConfirmationLink({ userId }),
            () => content.sent,
          )
        }
      >
        {pending ? content.pending : content.button}
      </Button>
      <ActionStatus message={message} messageRef={messageRef} />
    </section>
  );
}

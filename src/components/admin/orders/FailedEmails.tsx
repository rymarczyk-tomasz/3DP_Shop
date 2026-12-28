"use client";

import { ActionStatus } from "@/components/admin/ActionStatus";
import { useAdminAction } from "@/components/admin/use-admin-action";
import { Button } from "@/components/ui/Button";
import { LabelHeading } from "@/components/ui/Heading";
import { adminOrdersContent, orderActionErrors } from "@/content/pl/admin-orders";
import { resendEmail } from "@/lib/admin/order-change-actions";
import { formatDateTimePL } from "@/lib/dates";
import type { AdminOrderDetails } from "@/lib/types/admin-orders";

const { emails: content } = adminOrdersContent;

type FailedEmailsProps = { orderId: string; emails: AdminOrderDetails["failedEmails"] };

// E-mails of the order that did not go out. The retry job keeps trying a few times on its own;
// after that only this button sends them.
export function FailedEmails({ orderId, emails }: FailedEmailsProps) {
  const { message, pending, run, messageRef } = useAdminAction(orderActionErrors);

  return (
    <section className="space-y-3 empty:hidden">
      {emails.length > 0 && (
        <>
          <LabelHeading>{content.heading}</LabelHeading>
          <ul className="space-y-3">
            {emails.map(({ id, kind, lastAttemptAt }) => (
              <li key={id} className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold">{content.kinds[kind]}</p>
                  <p className="text-[13px] text-muted">
                    {content.lastAttempt(formatDateTimePL(lastAttemptAt))}
                  </p>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={pending}
                  aria-label={content.resendKind(content.kinds[kind])}
                  onClick={() =>
                    run(
                      () => resendEmail({ orderId, emailId: id }),
                      () => content.done,
                    )
                  }
                >
                  {content.resend}
                </Button>
              </li>
            ))}
          </ul>
        </>
      )}
      <ActionStatus message={message} messageRef={messageRef} />
    </section>
  );
}

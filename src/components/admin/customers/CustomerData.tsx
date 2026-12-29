"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { ActionDialog } from "@/components/admin/ActionDialog";
import { DownloadButton } from "@/components/admin/DownloadButton";
import { ConfirmationFields, emptyConfirmation } from "@/components/admin/form/ConfirmationFields";
import { useAdminAction } from "@/components/admin/use-admin-action";
import { Button } from "@/components/ui/Button";
import { LabelHeading } from "@/components/ui/Heading";
import { adminCustomersContent, customerActionErrors } from "@/content/pl/admin-customers";
import { deleteCustomer } from "@/lib/admin/customer-actions";
import { customerDeletedHref } from "@/lib/admin/customer-paths";
import type { CustomerDeletionBlocker, CustomerRef } from "@/lib/types/admin-customers";
import { confirmationSchema } from "@/lib/validation/settings-form";

const { data: content, export: exportTexts, remove } = adminCustomersContent;

type CustomerDataProps = { customer: CustomerRef; blocker: CustomerDeletionBlocker | null };

// What the shop has to do at a customer's request under RODO: a copy of the data and its removal.
export function CustomerData({ customer, blocker }: CustomerDataProps) {
  const router = useRouter();
  const [removing, setRemoving] = useState(false);
  const { message, setMessage, pending, run } = useAdminAction(customerActionErrors);
  const form = useForm<
    z.input<typeof confirmationSchema>,
    unknown,
    z.output<typeof confirmationSchema>
  >({
    resolver: zodResolver(confirmationSchema),
    defaultValues: emptyConfirmation,
  });

  function ask() {
    setMessage(null);
    form.reset(emptyConfirmation);
    setRemoving(true);
  }

  const submit = form.handleSubmit((confirmation) =>
    run(
      () => deleteCustomer({ customer, confirmation }),
      ({ notified }) => {
        // This page is about someone the shop no longer knows, so it does not stay in the history.
        router.replace(customerDeletedHref(notified ? "notified" : "not_notified"));
        return "";
      },
    ),
  );

  return (
    <section className="space-y-3">
      <LabelHeading>{content.heading}</LabelHeading>
      <p className="text-muted">{content.text}</p>
      <div className="flex flex-wrap items-start gap-3">
        <DownloadButton
          url="/api/admin/customers/export"
          body={customer}
          texts={exportTexts}
          errors={customerActionErrors}
        />
        {blocker === null && (
          <Button variant="danger" onClick={ask}>
            {remove.button}
          </Button>
        )}
      </div>
      {blocker && <p className="text-muted">{customerActionErrors[blocker]}</p>}
      <ActionDialog
        texts={{ ...remove, description: remove.description[customer.kind] }}
        open={removing}
        danger
        pending={pending}
        message={message}
        onClose={() => setRemoving(false)}
        onSubmit={() => void submit()}
      >
        <ConfirmationFields form={form} />
      </ActionDialog>
    </section>
  );
}

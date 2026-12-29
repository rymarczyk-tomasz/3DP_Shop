"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { ActionDialog } from "@/components/admin/ActionDialog";
import { ActionStatus } from "@/components/ui/ActionStatus";
import { useAdminAction } from "@/components/admin/use-admin-action";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { SectionCard } from "@/components/ui/SectionCard";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { settingsActionErrors, settingsFormContent } from "@/content/pl/settings-form";
import { updateBankAccount } from "@/lib/admin/settings-actions";
import { fieldProps } from "@/lib/form-field";
import type { AdminBankAccount } from "@/lib/types/admin-settings";
import { bankAccountFormSchema } from "@/lib/validation/settings-form";
import { ConfirmationFields, emptyConfirmation } from "@/components/admin/form/ConfirmationFields";

const { bank: content } = settingsFormContent;

type FormInput = z.input<typeof bankAccountFormSchema>;

const emptyAccount = { recipient: "", accountNumber: "", bankName: "" };

export function BankAccountForm({ version: openedVersion, account }: AdminBankAccount) {
  const [version, setVersion] = useState(openedVersion);
  const [removing, setRemoving] = useState(false);
  const { message, setMessage, pending, run, messageRef } = useAdminAction(settingsActionErrors);
  const form = useForm<FormInput, unknown, z.output<typeof bankAccountFormSchema>>({
    resolver: zodResolver(bankAccountFormSchema),
    mode: "onTouched",
    defaultValues: { ...(account ?? emptyAccount), ...emptyConfirmation },
  });

  function submit(account: typeof emptyAccount | null, done: string) {
    const { password, code } = form.getValues();
    run(
      () => updateBankAccount({ version, account, confirmation: { password, code } }),
      (result) => {
        setVersion(result.version);
        setRemoving(false);
        form.reset({ ...(account ?? emptyAccount), ...emptyConfirmation });
        return result.notified ? done : content.notNotified;
      },
    );
  }

  const save = form.handleSubmit(() => {
    const { recipient, accountNumber, bankName } = form.getValues();
    submit({ recipient, accountNumber, bankName }, content.saved);
  });

  // The account may be anything when it is removed.
  async function askToRemove() {
    if (!(await form.trigger(["password", "code"], { shouldFocus: true }))) return;
    setMessage(null);
    setRemoving(true);
  }

  return (
    <SectionCard title={content.title}>
      <form onSubmit={(event) => void save(event)} noValidate className="flex flex-col gap-4">
        <p className="text-sm text-muted">{content.intro}</p>
        <p className="text-sm text-muted">{content.earlierOrders}</p>
        <Input label={content.recipient} autoComplete="off" {...fieldProps(form, "recipient")} />
        <Input
          label={content.accountNumber}
          hint={content.accountHint}
          inputMode="numeric"
          autoComplete="off"
          {...fieldProps(form, "accountNumber")}
        />
        <Input label={content.bankName} autoComplete="off" {...fieldProps(form, "bankName")} />
        <ConfirmationFields form={form} />
        <div className="flex flex-wrap gap-3">
          <SubmitButton disabled={pending}>{content.submit}</SubmitButton>
          {account && (
            <Button variant="danger" disabled={pending} onClick={() => void askToRemove()}>
              {content.remove}
            </Button>
          )}
        </div>
        <ActionStatus message={removing ? null : message} messageRef={messageRef} />
      </form>
      <ActionDialog
        texts={content.removeDialog}
        open={removing}
        danger
        pending={pending}
        message={message}
        onClose={() => setRemoving(false)}
        onSubmit={() => submit(null, content.removed)}
      />
    </SectionCard>
  );
}

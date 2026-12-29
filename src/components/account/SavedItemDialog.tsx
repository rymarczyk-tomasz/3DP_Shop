"use client";

import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import type { FieldValues, UseFormReturn } from "react-hook-form";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { FormAlert } from "@/components/ui/FormAlert";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { accountContent } from "@/content/pl/account";
import type { AccountActionResult } from "@/lib/types/account";
import { accountActionError } from "./action-error";

const { common } = accountContent;

type SavedItemDialogProps<Input extends FieldValues, Output> = {
  texts: { add: string; edit: string };
  // The name of the item being edited, e.g. "Dom"; without it the dialog adds a new one.
  editedName?: string;
  form: UseFormReturn<Input, unknown, Output>;
  save: (data: Output) => Promise<AccountActionResult>;
  // The fields.
  children: ReactNode;
};

// Adds or edits one saved address or company: the button, the dialog and saving.
export function SavedItemDialog<Input extends FieldValues, Output>({
  texts,
  editedName,
  form,
  save,
  children,
}: SavedItemDialogProps<Input, Output>) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const isNew = editedName === undefined;
  const { isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (data) => {
    setServerError(null);
    const error = await accountActionError(() => save(data));
    if (error) {
      setServerError(error);
      return;
    }
    setOpen(false);
    if (isNew) form.reset();
    router.refresh();
  });

  return (
    <Dialog
      title={isNew ? texts.add : texts.edit}
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        setServerError(null);
      }}
      trigger={
        isNew ? (
          <Button size="sm">
            <Plus aria-hidden className="size-4" />
            {texts.add}
          </Button>
        ) : (
          <Button variant="secondary" size="sm" aria-label={`${common.edit}: ${editedName}`}>
            {common.edit}
          </Button>
        )
      }
    >
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        {children}
        {serverError && <FormAlert tone="error">{serverError}</FormAlert>}
        <SubmitButton disabled={isSubmitting} className="w-full">
          {isSubmitting ? common.saving : common.save}
        </SubmitButton>
      </form>
    </Dialog>
  );
}

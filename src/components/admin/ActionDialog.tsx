import type { ReactNode } from "react";
import type { ActionMessage } from "@/components/ui/ActionStatus";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { adminOrdersContent } from "@/content/pl/admin-orders";

const { actions: content } = adminOrdersContent;

export type ActionDialogTexts = {
  title: string;
  description: string;
  submit: string;
  pending?: string;
};

type ActionDialogProps = {
  texts: ActionDialogTexts;
  open: boolean;
  onClose: () => void;
  onSubmit: () => void;
  // From useAdminAction(). A refusal is read here, where the button was pressed.
  pending: boolean;
  message: ActionMessage | null;
  danger?: boolean;
  submitDisabled?: boolean;
  children?: ReactNode;
};

// What a dialog that is mounted only while open gets from its owner.
export type OpenActionDialog = Pick<ActionDialogProps, "pending" | "message" | "onClose">;

// The dialog of one admin action: what will happen, its fields and the button that does it.
export function ActionDialog({
  texts,
  open,
  onClose,
  onSubmit,
  pending,
  message,
  danger = false,
  submitDisabled = false,
  children,
}: ActionDialogProps) {
  return (
    <Dialog
      title={texts.title}
      description={texts.description}
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <form
        className="flex flex-col gap-4 wrap-anywhere"
        onSubmit={(event) => {
          event.preventDefault();
          onSubmit();
        }}
      >
        {children}
        {message?.failed && (
          <p role="alert" className="text-danger">
            {message.text}
          </p>
        )}
        <div className="flex flex-wrap gap-3">
          <SubmitButton
            variant={danger ? "danger" : "primary"}
            disabled={pending || submitDisabled}
          >
            {pending ? (texts.pending ?? content.pending) : texts.submit}
          </SubmitButton>
          <Button variant="secondary" onClick={onClose}>
            {content.back}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

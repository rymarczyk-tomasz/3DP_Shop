"use client";

import { useState } from "react";
import { ActionDialog } from "@/components/admin/ActionDialog";
import { ActionStatus } from "@/components/admin/ActionStatus";
import { SectionHeading } from "@/components/admin/Details";
import { useAdminAction } from "@/components/admin/use-admin-action";
import { Button } from "@/components/ui/Button";
import { Textarea } from "@/components/ui/Textarea";
import { adminReturnsContent } from "@/content/pl/admin-returns";
import { ReturnEvidence } from "@/generated/prisma/enums";
import {
  addReturnEvidence,
  closeReturnRequest,
  decideOnReturn,
  setReturnHold,
} from "@/lib/admin/return-actions";
import type { AdminReturnActions } from "@/lib/types/admin-returns";

const { actions: content } = adminReturnsContent;

type DialogName = "accept" | "reject" | "close";

type ReturnActionsProps = { returnId: string; actions: AdminReturnActions };

// Everything the admin can do with one request, except the refund itself (RefundSection). The
// server decides which buttons there are and checks each action again.
export function ReturnActions({ returnId, actions }: ReturnActionsProps) {
  const { message, setMessage, pending, run, messageRef } = useAdminAction();
  const [open, setOpen] = useState<DialogName | null>(null);
  // Kept here and not in the dialog: a failed action or a closed dialog loses nothing.
  // One draft per decision, so the text of one never goes out with the other.
  const [letters, setLetters] = useState({ accept: "", reject: "" });

  const show = (name: DialogName) => {
    setMessage(null);
    setOpen(name);
  };
  const closeWith = (text: string) => () => {
    setOpen(null);
    return text;
  };
  const dialog = { pending, message, onClose: () => setOpen(null) };
  const directActions = [
    {
      shown: actions.goodsArrived,
      label: content.goodsArrived,
      call: () => addReturnEvidence({ returnId, evidence: ReturnEvidence.GOODS }),
      done: content.evidenceDone,
    },
    {
      shown: actions.proofOfSending,
      label: content.proofOfSending,
      call: () => addReturnEvidence({ returnId, evidence: ReturnEvidence.PROOF_OF_SENDING }),
      done: content.evidenceDone,
    },
    {
      shown: actions.hold,
      label: content.hold,
      call: () => setReturnHold({ returnId, hold: true }),
      done: content.holdDone,
    },
    {
      shown: actions.resume,
      label: content.resume,
      call: () => setReturnHold({ returnId, hold: false }),
      done: content.resumeDone,
    },
  ].filter(({ shown }) => shown);
  const hasButtons = actions.decide || actions.close || directActions.length > 0;

  return (
    <section className="space-y-3">
      {hasButtons && (
        <>
          <SectionHeading>{content.heading}</SectionHeading>
          <div className="grid gap-3 sm:grid-cols-2">
            {actions.decide && (
              <>
                <Button onClick={() => show("accept")}>{content.accept.button}</Button>
                <Button variant="danger" onClick={() => show("reject")}>
                  {content.reject.button}
                </Button>
              </>
            )}
            {directActions.map(({ label, call, done }) => (
              <Button
                key={label}
                variant="secondary"
                disabled={pending}
                onClick={() => run(call, () => done)}
              >
                {label}
              </Button>
            ))}
            {actions.close && (
              <Button variant="secondary" onClick={() => show("close")}>
                {content.close.button}
              </Button>
            )}
          </div>
        </>
      )}
      <ActionStatus message={open === null ? message : null} messageRef={messageRef} />

      {(["accept", "reject"] as const).map((name) => (
        <ActionDialog
          key={name}
          {...dialog}
          texts={content[name]}
          open={open === name}
          danger={name === "reject"}
          onSubmit={() =>
            run(
              () => decideOnReturn({ returnId, accept: name === "accept", message: letters[name] }),
              closeWith(content[name].done),
            )
          }
        >
          <Textarea
            label={content[name].label}
            hint={content[name].hint}
            value={letters[name]}
            onChange={(event) => setLetters({ ...letters, [name]: event.target.value })}
            required
            maxLength={5000}
            rows={8}
          />
        </ActionDialog>
      ))}
      <ActionDialog
        {...dialog}
        texts={content.close}
        open={open === "close"}
        onSubmit={() => run(() => closeReturnRequest({ returnId }), closeWith(content.close.done))}
      />
    </section>
  );
}

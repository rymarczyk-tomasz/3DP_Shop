"use client";

import { useState } from "react";
import { ActionDialog } from "@/components/admin/ActionDialog";
import { ActionStatus } from "@/components/admin/ActionStatus";
import { useActionDialog } from "@/components/admin/use-action-dialog";
import { Button } from "@/components/ui/Button";
import { LabelHeading } from "@/components/ui/Heading";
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
  const { open, show, submit, run, pending, dialog, status } = useActionDialog<DialogName>();
  // Kept here and not in the dialog: a failed action or a closed dialog loses nothing.
  // One draft per decision, so the text of one never goes out with the other.
  const [letters, setLetters] = useState({ accept: "", reject: "" });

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
          <LabelHeading>{content.heading}</LabelHeading>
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
      <ActionStatus {...status} />

      {(["accept", "reject"] as const).map((name) => (
        <ActionDialog
          key={name}
          {...dialog}
          texts={content[name]}
          open={open === name}
          danger={name === "reject"}
          onSubmit={() =>
            submit(
              () => decideOnReturn({ returnId, accept: name === "accept", message: letters[name] }),
              () => content[name].done,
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
        onSubmit={() =>
          submit(
            () => closeReturnRequest({ returnId }),
            () => content.close.done,
          )
        }
      />
    </section>
  );
}

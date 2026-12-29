import type { RefObject } from "react";
import { cn } from "@/lib/cn";

export type ActionMessage = { text: string; failed: boolean };

type ActionStatusProps = {
  message: ActionMessage | null;
  // From useAdminAction(): takes the focus when the pressed button is gone.
  messageRef?: RefObject<HTMLParagraphElement | null>;
  // Success in muted text, for a result that changes nothing in the shop.
  quiet?: boolean;
  className?: string;
};

// The result of the last action, always on the page so screen readers announce a change.
export function ActionStatus({ message, messageRef, quiet = false, className }: ActionStatusProps) {
  const successClass = quiet ? "text-muted" : "text-success";
  return (
    <p
      ref={messageRef}
      tabIndex={messageRef && -1}
      role="status"
      className={cn("text-sm", message?.failed ? "text-danger" : successClass, className)}
    >
      {message?.text}
    </p>
  );
}

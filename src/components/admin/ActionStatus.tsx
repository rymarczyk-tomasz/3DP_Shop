import type { RefObject } from "react";
import type { ActionMessage } from "./use-admin-action";

type ActionStatusProps = {
  message: ActionMessage | null;
  // From useAdminAction(): takes the focus when the pressed button is gone.
  messageRef: RefObject<HTMLParagraphElement | null>;
};

// The result of the last action, always on the page so screen readers announce a change.
export function ActionStatus({ message, messageRef }: ActionStatusProps) {
  return (
    <p
      ref={messageRef}
      tabIndex={-1}
      role="status"
      className={message?.failed ? "text-sm text-danger" : "text-sm text-success"}
    >
      {message?.text}
    </p>
  );
}

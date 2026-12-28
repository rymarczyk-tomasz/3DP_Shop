import { X } from "lucide-react";
import type { ReactNode, RefObject } from "react";
import { IconButton } from "@/components/ui/IconButton";
import { adminContent } from "@/content/pl/admin";
import { cn } from "@/lib/cn";
import { ActionStatus } from "./ActionStatus";
import type { ActionMessage } from "./use-admin-action";

type ActionToastProps = {
  // Null hides it, also while a dialog shows the message itself.
  message: ActionMessage | null;
  // From useAdminAction().
  messageRef: RefObject<HTMLParagraphElement | null>;
  onClose: () => void;
  // Next to the message, such as "Cofnij".
  children?: ReactNode;
};

// The result of a change made in a list. It stays at the bottom of the screen, wherever the list
// is scrolled. Always on the page, so screen readers announce a new message.
export function ActionToast({ message, messageRef, onClose, children }: ActionToastProps) {
  return (
    <div
      className={cn(
        "pointer-events-none fixed inset-x-0 bottom-0 z-20 flex justify-center lg:pl-60",
        "px-[max(1rem,env(safe-area-inset-left))] pb-[max(1rem,env(safe-area-inset-bottom))]",
      )}
    >
      <div
        className={cn(
          "flex max-w-full items-center gap-2 rounded-option border border-border-strong bg-surface",
          "px-4 py-1.5 shadow-lg",
          message ? "pointer-events-auto" : "sr-only",
        )}
      >
        <ActionStatus message={message} messageRef={messageRef} className="min-w-0 wrap-anywhere" />
        {message && children}
        {message && (
          <IconButton variant="ghost" label={adminContent.closeMessage} onClick={onClose}>
            <X aria-hidden className="size-5" />
          </IconButton>
        )}
      </div>
    </div>
  );
}

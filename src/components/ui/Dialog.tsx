"use client";

import { X } from "lucide-react";
import { Dialog as DialogPrimitive } from "radix-ui";
import type { ReactElement, ReactNode } from "react";
import { uiContent } from "@/content/pl/ui";
import { cn } from "@/lib/cn";
import { iconButtonStyles } from "./IconButton";

const variantClasses = {
  center:
    "top-1/2 left-1/2 max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 rounded-card p-6",
  drawer:
    "inset-y-0 left-0 h-dvh w-[min(20rem,85vw)] pt-[max(1rem,env(safe-area-inset-top))] pr-4 pb-[max(1rem,env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))]",
  // The whole screen. The content gets all the space below the title.
  screen:
    "inset-0 grid h-dvh grid-rows-[auto_minmax(0,1fr)] pt-[max(1rem,env(safe-area-inset-top))] pr-[max(1rem,env(safe-area-inset-right))] pb-[max(1rem,env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))]",
};

type DialogProps = {
  title: string;
  description?: string;
  variant?: keyof typeof variantClasses;
  trigger?: ReactElement;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  // preventDefault() keeps the dialog open.
  onEscapeKeyDown?: (event: KeyboardEvent) => void;
  children: ReactNode;
};

// Radix Dialog traps focus and locks background scrolling, including touch scrolling on iOS.
export function Dialog({
  title,
  description,
  variant = "center",
  trigger,
  open,
  onOpenChange,
  onEscapeKeyDown,
  children,
}: DialogProps) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      {trigger && <DialogPrimitive.Trigger asChild>{trigger}</DialogPrimitive.Trigger>}
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-40 bg-inverse/60" />
        <DialogPrimitive.Content
          {...(description ? {} : { "aria-describedby": undefined })}
          onEscapeKeyDown={onEscapeKeyDown}
          className={cn(
            "fixed z-50 overflow-y-auto overscroll-contain bg-surface text-text",
            variantClasses[variant],
          )}
        >
          <div className="flex items-center justify-between gap-4">
            <DialogPrimitive.Title className="font-display text-3xl uppercase">
              {title}
            </DialogPrimitive.Title>
            <DialogPrimitive.Close
              aria-label={uiContent.closeDialog}
              className={iconButtonStyles({ variant: "ghost" })}
            >
              <X aria-hidden className="size-5" />
            </DialogPrimitive.Close>
          </div>
          {description && (
            <DialogPrimitive.Description className="mt-1 wrap-anywhere text-muted">
              {description}
            </DialogPrimitive.Description>
          )}
          <div className="mt-4">{children}</div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

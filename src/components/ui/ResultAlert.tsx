import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";
import { FormAlert } from "./FormAlert";

const takeFocus = (message: HTMLParagraphElement | null) => message?.focus();

// What a form turns into once it is sent. It takes the focus, because the button that was pressed is
// gone.
export function ResultAlert({ className, ...props }: ComponentProps<typeof FormAlert>) {
  return (
    <FormAlert tabIndex={-1} ref={takeFocus} className={cn("text-base", className)} {...props} />
  );
}

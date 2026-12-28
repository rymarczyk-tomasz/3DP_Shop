import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

const toneClasses = {
  error: "bg-danger-soft text-danger",
  info: "bg-info-soft text-info",
  success: "bg-success-soft text-success",
};

type FormAlertProps = ComponentProps<"p"> & { tone: keyof typeof toneClasses };

// A message on a coloured background: why a form was refused, or a notice at the top of a page.
export function FormAlert({ tone, className, ...props }: FormAlertProps) {
  return (
    <p
      role={tone === "error" ? "alert" : "status"}
      className={cn("rounded-option px-4 py-3 text-sm", toneClasses[tone], className)}
      {...props}
    />
  );
}

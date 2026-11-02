import { useId, type ComponentProps } from "react";
import { cn } from "@/lib/cn";
import { Field, fieldControlStyles, fieldDescriptionProps, type FieldMessages } from "./Field";

type TextareaProps = ComponentProps<"textarea"> & FieldMessages & { label: string };

export function Textarea({ label, hint, error, id, className, ...props }: TextareaProps) {
  const generatedId = useId();
  const fieldId = id ?? generatedId;

  return (
    <Field id={fieldId} label={label} hint={hint} error={error}>
      <textarea
        id={fieldId}
        className={cn(fieldControlStyles, "min-h-32 py-3", className)}
        {...fieldDescriptionProps(fieldId, { hint, error })}
        {...props}
      />
    </Field>
  );
}

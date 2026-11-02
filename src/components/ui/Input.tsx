import { useId, type ComponentProps } from "react";
import { cn } from "@/lib/cn";
import { Field, fieldControlStyles, fieldDescriptionProps, type FieldMessages } from "./Field";

type InputProps = ComponentProps<"input"> & FieldMessages & { label: string };

export function Input({ label, hint, error, id, className, ...props }: InputProps) {
  const generatedId = useId();
  const fieldId = id ?? generatedId;

  return (
    <Field id={fieldId} label={label} hint={hint} error={error}>
      <input
        id={fieldId}
        className={cn(fieldControlStyles, "h-12", className)}
        {...fieldDescriptionProps(fieldId, { hint, error })}
        {...props}
      />
    </Field>
  );
}

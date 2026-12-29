import { ChevronDown } from "lucide-react";
import { useId, type ComponentProps, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Field, fieldControlStyles, fieldDescriptionProps, type FieldMessages } from "./Field";

type SelectProps = ComponentProps<"select"> & FieldMessages & { label: ReactNode };

export function Select({ label, hint, error, id, className, children, ...props }: SelectProps) {
  const generatedId = useId();
  const fieldId = id ?? generatedId;

  return (
    <Field id={fieldId} label={label} hint={hint} error={error}>
      <div className="relative">
        <select
          id={fieldId}
          className={cn(fieldControlStyles, "h-12 appearance-none pr-12", className)}
          {...fieldDescriptionProps(fieldId, { hint, error })}
          {...props}
        >
          {children}
        </select>
        <ChevronDown
          aria-hidden
          className="pointer-events-none absolute top-1/2 right-4 size-5 -translate-y-1/2 text-muted"
        />
      </div>
    </Field>
  );
}

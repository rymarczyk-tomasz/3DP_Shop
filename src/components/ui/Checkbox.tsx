import { Check } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/cn";

type CheckboxProps = Omit<ComponentProps<"input">, "type"> & {
  label: ReactNode;
  // A slightly smaller label, for longer texts.
  compact?: boolean;
};

export function Checkbox({ label, compact = false, className, ...props }: CheckboxProps) {
  return (
    <label className={cn("inline-flex min-h-tap cursor-pointer items-center gap-3", className)}>
      <span className="grid size-5 shrink-0">
        <input
          type="checkbox"
          className="peer col-start-1 row-start-1 size-5 appearance-none rounded-[calc(var(--radius-field)/2)] border border-border-strong bg-bg checked:border-accent-ui checked:bg-accent-ui disabled:opacity-50"
          {...props}
        />
        <Check
          aria-hidden
          strokeWidth={3}
          className="pointer-events-none col-start-1 row-start-1 hidden size-5 p-0.5 text-on-accent-ui peer-checked:block"
        />
      </span>
      <span>{compact ? <span className="text-[15px]">{label}</span> : label}</span>
    </label>
  );
}

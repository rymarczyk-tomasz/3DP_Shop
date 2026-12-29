import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/cn";

type RadioCardProps = Omit<ComponentProps<"input">, "type"> & {
  label: string;
  description?: string;
  aside?: ReactNode;
};

export function RadioCard({ label, description, aside, className, ...props }: RadioCardProps) {
  return (
    <label
      className={cn(
        "flex min-h-16 cursor-pointer items-center gap-3 rounded-option border border-border-strong p-[15px]",
        "has-disabled:cursor-not-allowed has-disabled:border-dashed",
        "has-checked:border-2 has-checked:border-accent-ui has-checked:bg-accent-soft has-checked:p-3.5",
        className,
      )}
    >
      <input
        type="radio"
        className="size-5 shrink-0 appearance-none rounded-full border-2 border-border-strong checked:border-[6px] checked:border-accent-ui disabled:opacity-50"
        {...props}
      />
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{label}</span>
        {description && <span className="block text-sm text-muted">{description}</span>}
      </span>
      {aside}
    </label>
  );
}

"use client";

import { Switch as SwitchPrimitive } from "radix-ui";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/cn";

type SwitchProps = ComponentProps<typeof SwitchPrimitive.Root> & { label: ReactNode };

// The label keeps the 44 px tap target around the 48×28 control.
export function Switch({ label, className, ...props }: SwitchProps) {
  return (
    <label className={cn("inline-flex min-h-tap cursor-pointer items-center gap-3", className)}>
      <SwitchPrimitive.Root
        className="inline-flex h-7 w-12 shrink-0 items-center rounded-full bg-border-strong data-[state=checked]:bg-accent-ui disabled:cursor-not-allowed disabled:opacity-50"
        {...props}
      >
        <SwitchPrimitive.Thumb className="block size-5 translate-x-1 rounded-full bg-surface data-[state=checked]:translate-x-6 data-[state=checked]:bg-on-accent-ui" />
      </SwitchPrimitive.Root>
      <span>{label}</span>
    </label>
  );
}

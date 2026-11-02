import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

type CardProps = ComponentProps<"div"> & { hero?: boolean };

export function Card({ hero, className, ...props }: CardProps) {
  return (
    <div
      className={cn("bg-surface p-6", hero ? "rounded-hero md:p-14" : "rounded-card", className)}
      {...props}
    />
  );
}

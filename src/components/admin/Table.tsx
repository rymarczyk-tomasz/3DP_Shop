import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/cn";

// The shared parts of an admin table. Each table sets its own cell padding and which columns a
// phone drops.

export function TableHead({ children, ...props }: ComponentProps<"thead">) {
  return (
    <thead {...props}>
      <tr className="border-b border-border">{children}</tr>
    </thead>
  );
}

// A column header.
export function HeadCell({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <th
      scope="col"
      className={cn("px-3 py-2.5 text-left text-[13px] font-semibold text-muted", className)}
    >
      {children}
    </th>
  );
}

export function BodyRow({ className, ...props }: ComponentProps<"tr">) {
  return <tr className={cn("border-b border-border last:border-0", className)} {...props} />;
}

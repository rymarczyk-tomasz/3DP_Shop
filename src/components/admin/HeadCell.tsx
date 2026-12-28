import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

// A column header of an admin table.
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

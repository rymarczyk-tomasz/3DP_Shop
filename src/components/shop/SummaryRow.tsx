import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

type SummaryRowProps = { label: ReactNode; discount?: boolean; children: ReactNode };

// One line of an order summary: the cart, the checkout and the order page. It goes straight into
// a <dl> with two columns.
export function SummaryRow({ label, discount, children }: SummaryRowProps) {
  return (
    <>
      <dt className="text-muted">{label}</dt>
      <dd className={cn("text-right", discount && "text-success")}>{children}</dd>
    </>
  );
}

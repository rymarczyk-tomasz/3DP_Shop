import type { ReactNode } from "react";
import { Badge } from "@/components/ui/Badge";
import { adminRefundsContent as content } from "@/content/pl/admin-refunds";
import { PaymentStatus } from "@/generated/prisma/enums";
import { formatDatePL, formatDateTimePL } from "@/lib/dates";
import { formatPLN } from "@/lib/money";
import type { AdminRefund } from "@/lib/types/admin-refunds";

function toneOf(status: PaymentStatus) {
  if (status === PaymentStatus.FAILED) return "danger";
  return status === PaymentStatus.PENDING ? "info" : "success";
}

// One refund in the list; the children are its buttons.
export function RefundItem({ refund, children }: { refund: AdminRefund; children?: ReactNode }) {
  const lines = [
    ...refund.lines.map(({ name, quantity }) => content.line(name, quantity)),
    ...(refund.shippingGross > 0 ? [content.shippingLine] : []),
    ...(refund.overpayment ? [content.overpaymentLine] : []),
  ];
  const facts = [
    refund.settledAt
      ? content.settled(formatDatePL(refund.settledAt))
      : content.created(formatDateTimePL(refund.createdAt)),
    ...(refund.returnNumber ? [content.forReturn(refund.returnNumber)] : []),
    ...(refund.transferReference ? [content.reference(refund.transferReference)] : []),
  ];
  return (
    <li className="space-y-1 rounded-option bg-admin-bg p-4 wrap-anywhere">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-lg font-bold">{formatPLN(refund.amountGross)}</span>
        <Badge tone={toneOf(refund.status)}>{content.statuses[refund.status]}</Badge>
      </div>
      <p>{lines.join(", ")}</p>
      <p className="text-[13px] text-muted">{facts.join(" · ")}</p>
      {refund.waiting && <p className="text-sm">{content.waiting[refund.waiting]}</p>}
      {refund.conflict && <p className="text-sm text-danger">{content.conflict}</p>}
      <div className="flex flex-wrap gap-3 pt-2 empty:hidden">{children}</div>
    </li>
  );
}

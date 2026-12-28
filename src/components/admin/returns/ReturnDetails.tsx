import Link from "next/link";
import { DetailsCard, Strong, Tile } from "@/components/admin/Details";
import { RefundSection } from "@/components/admin/refunds/RefundSection";
import { LabelHeading } from "@/components/ui/Heading";
import { compactLinkStyles } from "@/components/ui/TextLink";
import { adminReturnsContent } from "@/content/pl/admin-returns";
import { returnsContent } from "@/content/pl/returns";
import { orderHref } from "@/lib/admin/order-paths";
import { formatDatePL, formatDateTimePL } from "@/lib/dates";
import type { AdminReturnDeadline, AdminReturnDetails } from "@/lib/types/admin-returns";
import { DeadlineLabel } from "./DeadlineLabel";
import { ReturnActions } from "./ReturnActions";
import { ReturnStatusBadge } from "./ReturnStatusBadge";

const { details: content, list } = adminReturnsContent;

const rules: Record<AdminReturnDeadline["kind"], string> = {
  refund: content.refundRule,
  reply: content.replyRule,
  held: content.heldRule,
};

function Letter({ heading, text, note }: { heading: string; text: string; note?: string }) {
  return (
    <section className="space-y-2">
      <LabelHeading>{heading}</LabelHeading>
      <p className="wrap-anywhere whitespace-pre-line">{text}</p>
      {note && <p className="text-[13px] text-muted">{note}</p>}
    </section>
  );
}

export function ReturnDetails({ request }: { request: AdminReturnDetails }) {
  const { deadline, actions, refunds } = request;
  return (
    <DetailsCard
      title={returnsContent.number(request.number)}
      subtitle={`${returnsContent.types[request.type]} · ${content.created(formatDateTimePL(request.createdAt))}`}
      badge={<ReturnStatusBadge status={request.status} />}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Tile heading={content.order}>
          <Link
            href={orderHref(request.orderNumber)}
            className={compactLinkStyles("font-semibold")}
          >
            {content.orderLink(request.orderNumber)}
          </Link>
          <p>{request.customerName || list.anonymized}</p>
        </Tile>
        <Tile heading={content.deadline}>
          {deadline && (
            <div className="mb-2">
              <DeadlineLabel deadline={deadline} />
            </div>
          )}
          <p>{deadline ? rules[deadline.kind] : content.noDeadline}</p>
          {request.refundHeldAt && <p>{content.held(formatDatePL(request.refundHeldAt))}</p>}
          {request.returnEvidence && request.returnEvidenceAt && (
            <Strong>
              {content.evidence(request.returnEvidence, formatDatePL(request.returnEvidenceAt))}
            </Strong>
          )}
        </Tile>
      </div>

      <section className="space-y-2">
        <LabelHeading>{content.items}</LabelHeading>
        <ul className="space-y-1">
          {request.items.map((item) => (
            <li key={item.orderItemId} className="flex justify-between gap-4">
              <span className="min-w-0 wrap-anywhere">{item.name}</span>
              <span className="shrink-0 text-muted">{content.quantity(item.quantity)}</span>
            </li>
          ))}
        </ul>
      </section>
      {request.reason && <Letter heading={content.reason} text={request.reason} />}
      {request.decisionMessage && request.decidedAt && (
        <Letter
          heading={content.decision}
          text={request.decisionMessage}
          note={content.decidedAt(formatDateTimePL(request.decidedAt))}
        />
      )}

      <ReturnActions returnId={request.id} actions={actions} />
      {/* Only what belongs to this request; the order's page shows the rest. */}
      <RefundSection
        orderId={request.orderId}
        data={{ ...refunds, form: actions.refund ? refunds.form : null, overpayments: [] }}
        request={{ id: request.id, items: request.items }}
      />
    </DetailsCard>
  );
}

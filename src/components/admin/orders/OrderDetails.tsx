import Link from "next/link";
import { InvoiceSection } from "@/components/admin/invoices/InvoiceSection";
import { ContactLinks, DetailsCard, Strong, Tile } from "@/components/admin/Details";
import { Badge, OrderStatusBadge } from "@/components/ui/Badge";
import { LabelHeading } from "@/components/ui/Heading";
import { ImagePlaceholder } from "@/components/ui/ImagePlaceholder";
import { compactLinkStyles, NewTabLink } from "@/components/ui/TextLink";
import { paymentMethodLabels } from "@/content/pl/admin";
import {
  adminOrdersContent,
  orderEventLabel,
  parcelProblemLabels,
  paymentStatusLabels,
  shipmentStatusLabels,
} from "@/content/pl/admin-orders";
import { returnsContent } from "@/content/pl/returns";
import { OrderStatus, PaymentMethod } from "@/generated/prisma/enums";
import { customerOfOrderHref } from "@/lib/admin/customer-paths";
import { returnHref } from "@/lib/admin/return-paths";
import { formatDateTimePL } from "@/lib/dates";
import { formatPLN } from "@/lib/money";
import type { AdminOrderDetails, OrderEventActor } from "@/lib/types/admin-orders";
import { FailedEmails } from "./FailedEmails";
import { OrderActions } from "./OrderActions";
import { RefundSection } from "@/components/admin/refunds/RefundSection";
import { OrderNoteForm } from "./OrderNoteForm";

const { details: content, actors, orderTitle } = adminOrdersContent;

function SumRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-muted">{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

const actorLabel = ({ kind, name }: OrderEventActor) =>
  name ? `${actors[kind]}: ${name}` : actors[kind];

const unpaid: readonly OrderStatus[] = [OrderStatus.NEW, OrderStatus.AWAITING_PAYMENT];

export function OrderDetails({ order }: { order: AdminOrderDetails }) {
  const { customer, shipment, buyer } = order;
  const deadline = unpaid.includes(order.status) ? order.paymentDeadlineAt : null;
  return (
    <DetailsCard
      title={orderTitle(order.number)}
      subtitle={content.placed(formatDateTimePL(order.createdAt))}
      badge={<OrderStatusBadge status={order.status} />}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Tile heading={content.customer}>
          {customer ? (
            <>
              <Strong>{customer.name}</Strong>
              <ContactLinks email={customer.email} phone={customer.phone} />
              <p>{customer.hasAccount ? content.account : content.guest}</p>
              {customer.hasPage && (
                <Link href={customerOfOrderHref(order.number)} className={compactLinkStyles()}>
                  {content.openCustomer}
                </Link>
              )}
            </>
          ) : (
            <p>{content.anonymized}</p>
          )}
        </Tile>

        <Tile heading={content.delivery}>
          <Strong>{order.shippingName}</Strong>
          {order.deliveryLine && <p>{order.deliveryLine}</p>}
          <p>{content.dispatch(order.estimatedDispatchDays)}</p>
          {shipment && (
            <div className="mt-2">
              {shipment.problem && (
                <Badge tone="danger" className="mb-1">
                  {parcelProblemLabels[shipment.problem]}
                </Badge>
              )}
              <p>{shipmentStatusLabels[shipment.status]}</p>
              {shipment.trackingNumber && (
                <p>
                  {content.trackingNumber}:{" "}
                  <span className="font-semibold text-text">{shipment.trackingNumber}</span>
                </p>
              )}
              {shipment.trackingUrl && (
                <NewTabLink
                  href={shipment.trackingUrl}
                  label={content.track}
                  hint={content.newWindow}
                />
              )}
            </div>
          )}
        </Tile>

        <Tile heading={content.payment}>
          <Strong>{paymentMethodLabels[order.paymentMethod]}</Strong>
          {order.paidAt && <p>{content.paidAt(formatDateTimePL(order.paidAt))}</p>}
          {deadline && <p>{content.deadline(formatDateTimePL(deadline))}</p>}
          {order.payments.length > 0 && (
            <ul aria-label={content.payments} className="mt-2 space-y-1">
              {order.payments.map((payment) => (
                <li key={payment.id}>
                  {paymentStatusLabels[payment.status]}: {formatPLN(payment.amountGross)},{" "}
                  {formatDateTimePL(payment.createdAt)}
                </li>
              ))}
            </ul>
          )}
        </Tile>

        {buyer && (
          <Tile heading={content.invoice}>
            <Strong>{buyer.companyName}</Strong>
            <p>{content.nip(buyer.nip)}</p>
            {buyer.address && <p>{buyer.address}</p>}
          </Tile>
        )}
      </div>

      <section className="space-y-3">
        <LabelHeading>{content.products}</LabelHeading>
        <ul className="space-y-2">
          {order.items.map((item) => (
            <li key={item.id} className="flex items-center gap-3">
              <ImagePlaceholder className="size-11 shrink-0 rounded-media max-sm:hidden" />
              <span className="min-w-0 flex-1 wrap-anywhere">
                {item.name}
                <span className="block text-[13px] text-muted">{content.sku(item.sku)}</span>
              </span>
              <span className="shrink-0 text-muted">{content.quantity(item.quantity)}</span>
              <span className="shrink-0 font-semibold whitespace-nowrap">
                {formatPLN(item.lineTotalGross)}
              </span>
            </li>
          ))}
        </ul>
        <dl className="space-y-1 border-t border-border pt-3">
          <SumRow label={content.itemsTotal} value={formatPLN(order.itemsGross)} />
          {order.discounts.map(({ label, amountGross }, index) => (
            <SumRow key={index} label={label} value={formatPLN(-amountGross)} />
          ))}
          <SumRow label={content.shipping} value={formatPLN(order.shippingGross)} />
          <div className="flex justify-between gap-4 text-xl font-bold">
            <dt>{content.total}</dt>
            <dd className="text-accent-text">{formatPLN(order.totalGross)}</dd>
          </div>
        </dl>
      </section>

      {/* The keys start the forms afresh for the next order opened from the list. */}
      <OrderActions
        key={`actions-${order.id}`}
        order={{
          id: order.id,
          number: order.number,
          cancelled: order.status === OrderStatus.CANCELLED,
          paysByTransfer: order.paymentMethod === PaymentMethod.BANK_TRANSFER,
          email: customer?.email ?? null,
          delivery: [order.shippingName, order.deliveryLine].filter(Boolean).join(": "),
          shipmentStatus: shipment?.status ?? null,
        }}
        actions={order.actions}
      />
      <FailedEmails orderId={order.id} emails={order.failedEmails} />
      <RefundSection key={`refunds-${order.id}`} orderId={order.id} data={order.refunds} />
      <InvoiceSection key={`invoices-${order.id}`} orderId={order.id} data={order.invoices} />
      {order.returns.length > 0 && (
        <section className="space-y-3">
          <LabelHeading>{content.returns}</LabelHeading>
          <ul>
            {order.returns.map((request) => (
              <li key={request.number} className="flex flex-wrap items-center gap-x-4">
                <Link
                  href={returnHref(request.number)}
                  className={compactLinkStyles("font-semibold")}
                >
                  {returnsContent.number(request.number)}
                </Link>
                <span>{returnsContent.typeShort[request.type]}</span>
                <span className="text-muted">{returnsContent.statuses[request.status]}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <OrderNoteForm key={order.id} orderId={order.id} note={order.internalNote} />

      <section className="space-y-3">
        <LabelHeading>{content.history}</LabelHeading>
        <ol className="space-y-3">
          {order.events.map((event) => (
            <li key={event.id} className="border-l-2 border-border pl-3">
              <p className="font-semibold">{orderEventLabel(event.type, event.fields)}</p>
              <p className="text-[13px] text-muted">
                {formatDateTimePL(event.createdAt)} · {actorLabel(event.actor)}
              </p>
            </li>
          ))}
        </ol>
      </section>
    </DetailsCard>
  );
}

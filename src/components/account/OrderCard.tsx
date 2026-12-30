import { ChevronDown } from "lucide-react";
import { ReorderButton } from "@/components/account/ReorderButton";
import { CancelOrder } from "@/components/order/CancelOrder";
import { InvoiceDownloads } from "@/components/order/InvoiceDownloads";
import { OrderProgress } from "@/components/order/OrderProgress";
import { ParcelTracking } from "@/components/order/ParcelTracking";
import { ButtonLink } from "@/components/ui/Button";
import { OrderStatusBadge } from "@/components/ui/Badge";
import { LabelHeading } from "@/components/ui/Heading";
import { ImagePlaceholder } from "@/components/ui/ImagePlaceholder";
import { accountContent, accountPaths } from "@/content/pl/account";
import { returnsContent } from "@/content/pl/returns";
import { TextLink } from "@/components/ui/TextLink";
import { reviewsContent } from "@/content/pl/reviews";
import type { AccountOrder } from "@/lib/account/orders";
import { formatDatePL } from "@/lib/dates";
import { formatPLN } from "@/lib/money";

const { orders: content } = accountContent;

function Meta({ label, value }: { label: string; value: string }) {
  return (
    <span className="flex flex-col leading-tight">
      <span className="text-[13px] text-muted">{label}</span>
      <span className="font-semibold">{value}</span>
    </span>
  );
}

// One order of screen 11. <details> opens without JavaScript, works with the keyboard and
// announces its state; the first order starts open.
export function OrderCard({ order, open }: { order: AccountOrder; open: boolean }) {
  return (
    <details
      open={open}
      className="group rounded-card bg-surface"
      data-testid={`order-${order.number}`}
    >
      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-8 gap-y-3 rounded-card p-5 md:px-6 [&::-webkit-details-marker]:hidden">
        <Meta label={content.number} value={`#${order.number}`} />
        <Meta label={content.date} value={formatDatePL(order.createdAt)} />
        <Meta label={content.total} value={formatPLN(order.totalGross)} />
        <OrderStatusBadge status={order.status} />
        <span className="ml-auto inline-flex min-h-tap items-center gap-1 font-semibold text-accent-text">
          <span className="group-open:hidden">{content.expand}</span>
          <span className="hidden group-open:inline">{content.collapse}</span>
          <ChevronDown aria-hidden className="size-5 transition-transform group-open:rotate-180" />
        </span>
      </summary>

      <div className="space-y-6 border-t border-border p-5 md:px-6">
        <OrderProgress progress={order.progress} />

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.65fr)]">
          <section aria-label={content.products} className="space-y-2">
            <LabelHeading as="h3">{content.products}</LabelHeading>
            <ul className="space-y-2">
              {order.items.map((item, index) => (
                <li
                  key={`${item.name}-${index}`}
                  className="flex items-center gap-4 rounded-option bg-bg p-3"
                >
                  <ImagePlaceholder className="size-12 shrink-0 rounded-media" />
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold wrap-break-word">{item.name}</p>
                    <p className="text-sm text-muted">{content.quantity(item.quantity)}</p>
                  </div>
                  <span className="font-semibold whitespace-nowrap">
                    {formatPLN(item.lineTotalGross)}
                  </span>
                </li>
              ))}
            </ul>
          </section>

          <section className="space-y-2 rounded-option bg-bg p-4">
            <LabelHeading as="h3">{content.delivery}</LabelHeading>
            <p>{order.shippingName}</p>
            {order.deliveryLine && <p className="text-muted">{order.deliveryLine}</p>}
            <ParcelTracking tracking={order.tracking} />
          </section>
        </div>

        <div className="flex flex-wrap gap-3">
          {order.paymentPath && <ButtonLink href={order.paymentPath}>{content.pay}</ButtonLink>}
          {order.canReorder && <ReorderButton orderNumber={order.number} />}
          {order.reviewLinks?.review && (
            <ButtonLink href={accountPaths.review(order.number)} variant="secondary">
              {reviewsContent.links[order.reviewLinks.review]}
            </ButtonLink>
          )}
          {order.canWithdraw && (
            <ButtonLink
              href={accountPaths.newReturn(order.number, "odstapienie")}
              variant="secondary"
            >
              {returnsContent.account.withdraw}
            </ButtonLink>
          )}
          {order.canComplain && (
            <ButtonLink
              href={accountPaths.newReturn(order.number, "reklamacja")}
              variant="secondary"
            >
              {returnsContent.account.complain}
            </ButtonLink>
          )}
          {order.canCancel && (
            <CancelOrder target={{ kind: "account", orderNumber: order.number }} />
          )}
          <InvoiceDownloads invoices={order.invoices} />
        </div>
        {order.reviewLinks?.withdrawalPath && (
          <TextLink href={order.reviewLinks.withdrawalPath}>
            {reviewsContent.links.withdraw}
          </TextLink>
        )}
      </div>
    </details>
  );
}

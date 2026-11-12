import { ChevronDown, ExternalLink } from "lucide-react";
import Link from "next/link";
import { ReorderButton } from "@/components/account/ReorderButton";
import { buttonStyles } from "@/components/ui/Button";
import { OrderStatusBadge } from "@/components/ui/Badge";
import { ImagePlaceholder } from "@/components/ui/ImagePlaceholder";
import { accountContent, accountPaths } from "@/content/pl/account";
import { orderStatusLabels } from "@/content/pl/ui";
import type { AccountOrder } from "@/lib/account/orders";
import { cn } from "@/lib/cn";
import { formatDatePL, formatDayMonthPL } from "@/lib/dates";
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

function Progress({ order }: { order: AccountOrder }) {
  const { progress } = order;
  if (progress.kind === "closed") {
    return (
      <p className="flex flex-wrap items-center gap-3">
        <OrderStatusBadge status={progress.status} />
        {progress.date && (
          <span className="text-muted">
            {content.closedOn(orderStatusLabels[progress.status], formatDatePL(progress.date))}
          </span>
        )}
      </p>
    );
  }
  return (
    <ol aria-label={content.progressLabel} className="grid grid-cols-5 gap-2 md:gap-3">
      {progress.steps.map((step, index) => (
        <li key={content.steps[index]} className="min-w-0 space-y-2">
          <span
            aria-hidden
            className={cn("block h-1.5 rounded-full", step.done ? "bg-accent-ui" : "bg-border")}
          />
          <span
            className={cn(
              "block truncate text-[13px] font-semibold md:text-sm",
              !step.done && "text-muted",
            )}
          >
            {content.steps[index]}
            <span className="sr-only">
              {" – "}
              {step.done ? content.stepDone : content.stepPending}
            </span>
          </span>
          <span className="block text-[13px] text-muted">
            {step.date ? formatDayMonthPL(step.date) : content.noDate}
          </span>
        </li>
      ))}
    </ol>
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
        <Progress order={order} />

        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.65fr)]">
          <section aria-label={content.products} className="space-y-2">
            <h3 className="text-[13px] font-semibold tracking-widest text-muted uppercase">
              {content.products}
            </h3>
            <ul className="space-y-2">
              {order.items.map((item, index) => (
                <li
                  key={`${item.name}-${index}`}
                  className="flex items-center gap-4 rounded-option bg-bg p-3"
                >
                  <ImagePlaceholder className="size-12 shrink-0 rounded-media" />
                  <span className="min-w-0 flex-1 font-semibold">{item.name}</span>
                  <span className="text-muted">{content.quantity(item.quantity)}</span>
                  <span className="font-semibold whitespace-nowrap">
                    {formatPLN(item.lineTotalGross)}
                  </span>
                </li>
              ))}
            </ul>
          </section>

          <section className="space-y-2 rounded-option bg-bg p-4">
            <h3 className="text-[13px] font-semibold tracking-widest text-muted uppercase">
              {content.delivery}
            </h3>
            <p>{order.shippingName}</p>
            {order.deliveryLine && <p className="text-muted">{order.deliveryLine}</p>}
            {order.trackingNumber && (
              <p>
                <span className="text-muted">{content.trackingNumber}: </span>
                <span className="font-semibold">{order.trackingNumber}</span>
              </p>
            )}
            {order.trackingUrl && (
              <a
                href={order.trackingUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-tap items-center gap-1 font-semibold text-accent-text underline underline-offset-4"
              >
                {content.track}
                <ExternalLink aria-hidden className="size-4" />
                <span className="sr-only">{content.newWindow}</span>
              </a>
            )}
          </section>
        </div>

        <div className="flex flex-wrap gap-3">
          {order.paymentPath && (
            <Link href={order.paymentPath} className={buttonStyles({})}>
              {content.pay}
            </Link>
          )}
          {order.canReorder && <ReorderButton orderNumber={order.number} />}
          {order.canReport && (
            <Link
              href={accountPaths.newReturn(order.number)}
              className={buttonStyles({ variant: "secondary" })}
            >
              {content.report}
            </Link>
          )}
        </div>
      </div>
    </details>
  );
}

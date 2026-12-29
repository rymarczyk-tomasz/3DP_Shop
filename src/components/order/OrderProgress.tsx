import { orderContent } from "@/content/pl/order";
import { orderStatusLabels } from "@/content/pl/ui";
import { cn } from "@/lib/cn";
import { formatDatePL, formatDayMonthPL } from "@/lib/dates";
import type { OrderProgress as Progress } from "@/lib/orders/order-progress";

const { progress: content } = orderContent;

// The steps of an order, in the account and on the order page. A cancelled or refunded order has
// no steps: the status badge next to it says what happened, this adds the date. On a phone the steps are a list, because five names do not fit in a row.
export function OrderProgress({ progress }: { progress: Progress }) {
  if (progress.kind === "closed") {
    return progress.date ? (
      <p className="text-muted">
        {content.closedOn(orderStatusLabels[progress.status], formatDatePL(progress.date))}
      </p>
    ) : null;
  }
  return (
    <ol aria-label={content.label} className="grid gap-2 sm:grid-cols-5 md:gap-3">
      {progress.steps.map((step, index) => (
        <li
          key={content.steps[index]}
          className="flex min-w-0 items-center gap-3 sm:block sm:space-y-2"
        >
          <span
            aria-hidden
            className={cn(
              "block h-1.5 w-8 shrink-0 rounded-full sm:w-auto",
              step.done ? "bg-accent-ui" : "bg-border",
            )}
          />
          <span
            className={cn(
              "block flex-1 text-sm font-semibold sm:text-[13px] md:text-sm",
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

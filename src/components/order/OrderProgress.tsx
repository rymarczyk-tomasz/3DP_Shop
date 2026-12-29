import { orderContent } from "@/content/pl/order";
import { orderStatusLabels } from "@/content/pl/ui";
import { cn } from "@/lib/cn";
import { formatDatePL, formatDayMonthPL } from "@/lib/dates";
import type { OrderProgress as Progress } from "@/lib/orders/order-progress";

const { progress: content } = orderContent;

// The steps of an order, in the account and on the order page. A cancelled or refunded order has
// no steps: the status badge next to it says what happened, this adds the date.
export function OrderProgress({ progress }: { progress: Progress }) {
  if (progress.kind === "closed") {
    return progress.date ? (
      <p className="text-muted">
        {content.closedOn(orderStatusLabels[progress.status], formatDatePL(progress.date))}
      </p>
    ) : null;
  }
  return (
    <ol aria-label={content.label} className="grid grid-cols-5 gap-2 md:gap-3">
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

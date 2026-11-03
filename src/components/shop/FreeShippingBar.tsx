import { Check, Truck } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { cartContent } from "@/content/pl/cart";
import { formatPLN } from "@/lib/money";
import type { FreeShippingProgress } from "@/lib/types/cart";

const { freeShipping: content } = cartContent;

type FreeShippingBarProps = { progress: FreeShippingProgress; byCode: boolean };

export function FreeShippingBar({ progress, byCode }: FreeShippingBarProps) {
  const reached = progress.qualifies || byCode;
  const percent = reached
    ? 100
    : Math.floor(
        ((progress.thresholdGross - progress.missingGross) / progress.thresholdGross) * 100,
      );

  return (
    <Card className="p-5">
      <p className="mb-3 flex items-center gap-2 font-semibold">
        {reached ? (
          <Check aria-hidden className="size-5 shrink-0 text-success" />
        ) : (
          <Truck aria-hidden className="size-5 shrink-0 text-muted" />
        )}
        {reached
          ? byCode && !progress.qualifies
            ? content.byCode
            : content.reached
          : content.missing(formatPLN(progress.missingGross))}
      </p>
      <div
        role="progressbar"
        aria-label={content.progressLabel}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        className="h-2 overflow-hidden rounded-full bg-border"
      >
        <div className="h-full rounded-full bg-accent-ui" style={{ width: `${percent}%` }} />
      </div>
      <p className="mt-2 text-[13px] text-muted">{content.afterDiscount}</p>
    </Card>
  );
}

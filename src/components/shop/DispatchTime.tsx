import { Truck } from "lucide-react";
import { catalogContent } from "@/content/pl/catalog";
import { ProductAvailability } from "@/generated/prisma/enums";
import { cn } from "@/lib/cn";

const { dispatch } = catalogContent;

type DispatchTimeProps = {
  availability: ProductAvailability;
  dispatchDays: number;
  salesPaused: boolean;
};

export function DispatchTime({ availability, dispatchDays, salesPaused }: DispatchTimeProps) {
  const isMadeToOrder = availability === ProductAvailability.MADE_TO_ORDER;

  return (
    <p
      className={cn(
        "flex items-center gap-2 text-sm font-semibold",
        salesPaused ? "text-muted" : isMadeToOrder ? "text-info" : "text-success",
      )}
    >
      <Truck aria-hidden className="size-5 shrink-0" />
      {salesPaused
        ? dispatch.unavailable
        : isMadeToOrder
          ? dispatch.madeToOrder(dispatchDays)
          : dispatch.ready}
    </p>
  );
}

import { layoutContent } from "@/content/pl/layout";
import { formatPLN } from "@/lib/money";
import type { DeliveryNotice } from "@/lib/types/catalog";

const { infoBar } = layoutContent;

// Parts without a value in the shipping settings are left out.
export function InfoBar({
  freeShippingThresholdGross,
  dispatchTime,
  text,
}: DeliveryNotice & { text: string | null }) {
  const details = [
    ...(freeShippingThresholdGross === null
      ? []
      : [infoBar.freeShipping(formatPLN(freeShippingThresholdGross))]),
    ...(dispatchTime === null ? [] : [infoBar.dispatch(dispatchTime)]),
  ];

  return (
    <div className="bg-surface pt-safe text-[13px] text-muted print:hidden">
      <p className="page-shell py-2 text-center font-semibold">
        {details.length > 0 && (
          <span>
            {details.join(" · ")}
            <span className="hidden sm:inline">{" · "}</span>
          </span>
        )}
        <span
          className={
            details.length > 0
              ? "hidden font-semibold text-accent-text sm:inline"
              : "font-semibold text-accent-text"
          }
        >
          {text ?? infoBar.text}
        </span>
      </p>
    </div>
  );
}

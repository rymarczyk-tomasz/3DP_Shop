import { Info } from "lucide-react";
import { ClearPendingOrderCookie } from "@/components/order/ClearPendingOrderCookie";
import { ButtonLink } from "@/components/ui/Button";
import { orderContent } from "@/content/pl/order";
import { loadPendingOrderBanner } from "@/lib/orders/pending-order";

const { pendingBanner: content } = orderContent;

// "Masz nieopłacone zamówienie nr N" in the cart and at checkout, for a customer who left the
// payment page with "back".
export async function PendingOrderBanner() {
  const banner = await loadPendingOrderBanner();
  if (banner.kind === "stale") {
    return <ClearPendingOrderCookie />;
  }
  if (banner.kind === "none") {
    return null;
  }
  return (
    <div
      role="status"
      className="mb-5 flex flex-col gap-3 rounded-option bg-info-soft p-4 text-info sm:flex-row sm:items-center sm:justify-between"
    >
      <p className="flex items-center gap-3 font-semibold">
        <Info aria-hidden className="size-5 shrink-0" />
        {content.text(banner.number)}
      </p>
      <ButtonLink href={banner.href} size="sm" className="self-start sm:self-auto">
        {content.cta}
      </ButtonLink>
    </div>
  );
}

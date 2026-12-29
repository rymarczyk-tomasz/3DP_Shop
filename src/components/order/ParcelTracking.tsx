import { NewTabLink } from "@/components/ui/TextLink";
import { orderContent } from "@/content/pl/order";
import type { ParcelTracking as Tracking } from "@/lib/orders/parcel-tracking";

const { tracking: content } = orderContent;

// The parcel's number and the carrier's page, in the account and on the order page.
export function ParcelTracking({ tracking }: { tracking: Tracking | null }) {
  if (!tracking) return null;
  return (
    <>
      {tracking.number && (
        <p>
          <span className="text-muted">{content.number}: </span>
          <span className="font-semibold break-all">{tracking.number}</span>
        </p>
      )}
      {tracking.url && (
        <NewTabLink
          href={tracking.url}
          label={content.track}
          hint={content.newWindow}
          className="font-semibold"
        />
      )}
    </>
  );
}

import { Badge } from "@/components/ui/Badge";
import { returnsContent } from "@/content/pl/returns";
import type { ReturnStatus } from "@/generated/prisma/enums";

const tones = {
  NEW: "info",
  ACCEPTED: "success",
  REJECTED: "danger",
  REFUNDED: "neutral",
} as const satisfies Record<ReturnStatus, string>;

export function ReturnStatusBadge({ status }: { status: ReturnStatus }) {
  return <Badge tone={tones[status]}>{returnsContent.statuses[status]}</Badge>;
}

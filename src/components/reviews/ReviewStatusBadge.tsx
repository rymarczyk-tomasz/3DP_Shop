import { Badge } from "@/components/ui/Badge";
import { reviewsContent } from "@/content/pl/reviews";
import type { ReviewStatus } from "@/generated/prisma/enums";

const tones = { PENDING: "info", APPROVED: "success", REJECTED: "danger" } as const;

export function ReviewStatusBadge({ status }: { status: ReviewStatus }) {
  return <Badge tone={tones[status]}>{reviewsContent.statuses[status]}</Badge>;
}

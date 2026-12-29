import { Badge } from "@/components/ui/Badge";
import { inquiryStatusLabels } from "@/content/pl/admin-inquiries";
import type { RequestStatus } from "@/generated/prisma/enums";

const tones = {
  NEW: "info",
  QUOTING: "accent",
  QUOTE_SENT: "accent",
  ACCEPTED: "success",
  REJECTED: "neutral",
} as const satisfies Record<RequestStatus, string>;

export function InquiryStatusBadge({ status }: { status: RequestStatus }) {
  return <Badge tone={tones[status]}>{inquiryStatusLabels[status]}</Badge>;
}

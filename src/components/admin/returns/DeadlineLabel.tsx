import { Badge } from "@/components/ui/Badge";
import { adminReturnsContent } from "@/content/pl/admin-returns";
import type { AdminReturnDeadline } from "@/lib/types/admin-returns";
import { formatDayKeyPL } from "@/lib/warsaw-day";

const { deadline: content } = adminReturnsContent;

const tones = { overdue: "danger", close: "accent", later: "neutral" } as const;

// By when to act. Text, not only colour, tells that the day has passed.
export function DeadlineLabel({ deadline }: { deadline: AdminReturnDeadline | null }) {
  if (!deadline) return <span className="text-muted">{content.none}</span>;
  if (deadline.kind === "held") return <Badge tone="neutral">{content.held}</Badge>;
  const text = content[deadline.kind](formatDayKeyPL(deadline.day));
  return (
    <Badge tone={tones[deadline.urgency]}>
      {deadline.urgency === "overdue" ? `${text} (${content.overdue})` : text}
    </Badge>
  );
}
